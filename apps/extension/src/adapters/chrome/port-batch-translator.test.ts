import { describe, expect, mock, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import { fakeRuntimePort } from "@lambe/translation/application/testing/fake-runtime-port";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { SegmentDraft, SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { PortBatchTranslator } from "./port-batch-translator";

const request: BatchRequest = {
  segments: [{ id: "0", markup: "Hello" }],
  source: Option.none(),
  target: LanguageCode.create("fr").getValue(),
  brief: {
    kind: "page",
    host: "x.test",
    url: "https://x.test/",
    title: "",
    description: "",
    headings: [],
    sourceLanguage: Option.none(),
  },
  cachePolicy: "use",
};

const bonjour: SegmentOutcome = {
  id: "0",
  status: "translated",
  markup: "Bonjour",
  fromCache: false,
};

function setup() {
  const ports = [fakeRuntimePort(), fakeRuntimePort()];
  let opened = 0;
  const connect = mock(() => {
    const next = ports[opened];

    opened += 1;

    if (next === undefined) throw new Error("No more ports.");

    return next.port;
  });
  const clock = { now: 0 };
  const translator = new PortBatchTranslator(connect, () => clock.now);

  return { ports, connect, translator, clock };
}

describe("PortBatchTranslator", () => {
  test("streams_outcomes_then_resolves_with_the_done_response_on_one_lazy_port", async () => {
    const { ports, connect, translator } = setup();
    const [first] = ports;
    const onOutcome = mock((_outcome: SegmentOutcome) => {});
    const onDraft = mock((_draft: SegmentDraft) => {});
    const draft: SegmentDraft = { id: "0", status: "written", markup: "Bon" };
    expect(connect).not.toHaveBeenCalled();

    const pending = translator.translate(request, { onOutcome, onDraft });
    first?.deliver({ type: "draft", requestId: "1", draft });
    first?.deliver({ type: "outcome", requestId: "1", outcome: bonjour });
    first?.deliver({
      type: "done",
      requestId: "1",
      response: { ok: true, outcomes: [bonjour] },
      concurrency: 1,
    });
    const result = await pending;
    const second = translator.translate(request);
    first?.deliver({
      type: "done",
      requestId: "2",
      response: { ok: true, outcomes: [] },
      concurrency: 1,
    });
    await second;

    expect(onDraft.mock.calls).toEqual([[draft]]);
    expect(onOutcome.mock.calls).toEqual([[bonjour]]);
    expect(result.getValue()).toEqual([bonjour]);
    expect(connect).toHaveBeenCalledTimes(1);
    expect(first?.posted()[0]).toMatchObject({
      type: "translate",
      requestId: "1",
      payload: { target: "fr", source: null, cachePolicy: "use" },
    });
  });

  test("reports_no_concurrency_until_a_done_message_carries_one", async () => {
    const { ports, translator } = setup();
    const [first] = ports;
    const before = translator.concurrency();

    const pending = translator.translate(request);
    first?.deliver({
      type: "done",
      requestId: "1",
      response: { ok: true, outcomes: [] },
      concurrency: 3,
    });
    await pending;

    expect(before.isNone()).toBe(true);
    expect(translator.concurrency().unwrap()).toBe(3);
  });

  test("concurrency_learned_by_the_worker_is_known_as_soon_as_the_port_opens", () => {
    const { ports, connect, translator } = setup();
    const [first] = ports;

    translator.warmUp();
    first?.deliver({ type: "capacity", concurrency: 1 });
    const known = translator.concurrency();
    translator.warmUp();

    expect(known.unwrap()).toBe(1);
    expect(connect).toHaveBeenCalledTimes(1);
  });

  test("done_message_without_concurrency_is_accepted_and_leaves_it_unknown", async () => {
    const { ports, translator } = setup();
    const [first] = ports;

    const pending = translator.translate(request);
    first?.deliver({ type: "done", requestId: "1", response: { ok: true, outcomes: [] } });
    const result = await pending;

    expect(result.getValue()).toEqual([]);
    expect(translator.concurrency().isNone()).toBe(true);
  });

  test("error_and_malformed_done_messages_map_to_failures", async () => {
    const { ports, translator } = setup();
    const [first] = ports;
    const error: ProviderError = { code: "PROVIDER_TIMEOUT", message: "Ollama did not answer." };

    const failing = translator.translate(request);
    const malformed = translator.translate(request);
    first?.deliver({
      type: "done",
      requestId: "1",
      response: { ok: false, error },
      concurrency: 1,
    });
    first?.deliver({ type: "done", requestId: "2", response: "nope" });

    expect((await failing).getError()).toEqual(error);
    expect((await malformed).getError().code).toBe("PROVIDER_BAD_RESPONSE");
  });

  test("aborted_signal_posts_cancel_and_fails_with_REQUEST_CANCELLED", async () => {
    const { ports, translator } = setup();
    const controller = new AbortController();

    const pending = translator.translate(request, { signal: controller.signal });
    controller.abort();

    expect((await pending).getError().code).toBe("REQUEST_CANCELLED");
    expect(ports[0]?.posted()[1]).toEqual({ type: "cancel", requestId: "1" });
  });

  test("port_disconnect_fails_pending_requests_with_REQUEST_CANCELLED_and_reconnects", async () => {
    const { ports, connect, translator } = setup();
    const [first, second] = ports;

    const pending = translator.translate(request);
    first?.disconnect();
    const cancelled = await pending;
    const retried = translator.translate(request);
    second?.deliver({
      type: "done",
      requestId: "2",
      response: { ok: true, outcomes: [bonjour] },
      concurrency: 1,
    });

    expect(cancelled.getError().code).toBe("REQUEST_CANCELLED");
    expect((await retried).getValue()).toEqual([bonjour]);
    expect(connect).toHaveBeenCalledTimes(2);
  });

  test("closing_disconnects_the_port_and_cancels_what_is_pending", async () => {
    const { ports, translator } = setup();
    const [first] = ports;

    const pending = translator.translate(request);
    translator.close();

    expect((await pending).getError().code).toBe("REQUEST_CANCELLED");
    expect(first?.port.disconnect).toHaveBeenCalledTimes(1);
  });

  test("closing_after_the_extension_was_updated_is_not_a_failure", () => {
    const { ports, translator } = setup();

    void translator.translate(request);
    ports[0]?.port.disconnect.mockImplementation(() => {
      throw new Error("Extension context invalidated.");
    });

    expect(() => translator.close()).not.toThrow();
  });

  test.each([
    ["reconnects_while_the_model_may_be_loaded", 30_000, 2],
    ["stays_away_once_the_model_is_gone", 300_000, 1],
    ["does_not_loop_on_a_worker_that_dies_at_once", 10, 1],
  ])("a_dead_worker_%s", (_case, diedAfterMs, connections) => {
    const { ports, connect, translator, clock } = setup();

    void translator.translate(request);
    ports[0]?.deliver({ type: "done", requestId: "1", response: { ok: true, outcomes: [] } });
    clock.now = diedAfterMs;
    ports[0]?.disconnect();

    expect(connect).toHaveBeenCalledTimes(connections);
  });

  test("connect_failure_maps_to_PROVIDER_UNREACHABLE", async () => {
    const translator = new PortBatchTranslator(
      mock(() => {
        throw new Error("Extension context invalidated.");
      }),
    );

    const result = await translator.translate(request);

    expect(result.getError()).toMatchObject({
      code: "PROVIDER_UNREACHABLE",
      message: expect.stringContaining("Extension context invalidated."),
    });
  });
});
