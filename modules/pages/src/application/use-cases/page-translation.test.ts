import { describe, expect, mock, spyOn, test } from "bun:test";
import { EventBus } from "@lambe/kernel/event-bus";
import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { Pause } from "@lambe/translation/application/dispatch/pause";
import type { BatchTranslateOptions } from "@lambe/translation/application/ports/batch-translator";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import {
  type ProviderError,
  providerError,
  requestCancelled,
} from "@lambe/translation/domain/contract/provider-error";
import type { SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import type { ProximityRank } from "@lambe/translation/domain/dispatch/translation-queue";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { ViewState } from "@lambe/translation/domain/state/view-state";
import type { Block } from "@lambe/translation/domain/text/block";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { createPageTranslation, type PageTranslation } from "../page-translation";
import { InMemoryPageSurface } from "../testing/in-memory-page-surface";

const language = (code: string): LanguageCode => LanguageCode.create(code).getValue();

const target = language("fr");

const brief: PageBrief = {
  kind: "page",
  host: "github.com",
  url: "https://github.com/about-forks",
  title: "About forks",
  description: "A fork is a new repository that shares code with an upstream repository.",
  headings: ["About forks"],
  sourceLanguage: Option.some(language("en")),
};

const blockId = (value: string): BlockId => BlockId.create(value).getValue();

const block = (id: string, ...nodes: InlineNode[]): Block => ({
  id: blockId(id),
  nodes,
  role: "main",
  language: Option.none(),
});

const text = (value: string): InlineNode => ({ kind: "text", text: value });

const group = (key: number, ...children: InlineNode[]): InlineNode => ({
  kind: "group",
  key,
  children,
});

const paragraph = (id: string, sentence: string): Block => block(id, text(sentence));

const menu = (id: string, label: string): Block => ({ ...paragraph(id, label), role: "menu" });

const side = (id: string, label: string): Block => ({ ...paragraph(id, label), role: "side" });

const never = (id: string, label: string): Block => ({ ...paragraph(id, label), role: "never" });

type Translate = (
  request: BatchRequest,
  options?: BatchTranslateOptions,
) => Promise<Result<SegmentOutcome[], ProviderError>>;

const translatedWith =
  (render: (markup: string, request: BatchRequest) => string | undefined): Translate =>
  async (request) =>
    Result.ok(
      request.segments.map((segment): SegmentOutcome => {
        const markup = render(segment.markup, request);

        if (markup === undefined)
          return { id: segment.id, status: "failed", code: "SEGMENT_TOO_LONG" };

        return { id: segment.id, status: "translated", markup, fromCache: false };
      }),
    );

const french = translatedWith((markup, request) =>
  request.cachePolicy === "refresh" ? `fresh ${markup}` : `fr ${markup}`,
);

const refusingForks = translatedWith((markup) =>
  markup.startsWith("Forks") ? undefined : `fr ${markup}`,
);

const forbidden = providerError("PROVIDER_FORBIDDEN_ORIGIN", "Ollama refused the origin.");

const broken = providerError("PROVIDER_BAD_RESPONSE", "Ollama answered with HTTP 500.");

function setup(
  options: {
    blocks?: Block[];
    brief?: PageBrief;
    translate?: Translate;
    detect?: (text: string) => Option<LanguageCode>;
    maxSegmentsPerRequest?: number;
    firstRequestSegments?: number;
    concurrency?: () => Option<number>;
    maxConcurrency?: number;
    pause?: Pause;
  } = {},
) {
  const surface = new InMemoryPageSurface(options.brief ?? brief, options.blocks ?? []);
  const translator = { translate: mock(options.translate ?? french) };
  const detect = options.detect ?? (() => Option.none<LanguageCode>());
  const detector = { detect: mock(async (input: string) => detect(input)) };
  const capacity = { concurrency: options.concurrency ?? (() => Option.some(1)) };
  const service = createPageTranslation({
    surface,
    translator,
    capacity,
    detector,
    target,
    events: new EventBus(),
    maxConcurrency: options.maxConcurrency ?? 8,
    maxSegmentsPerRequest: options.maxSegmentsPerRequest ?? 8,
    firstRequestSegments: options.firstRequestSegments ?? 8,
    pause: options.pause ?? (async () => undefined),
  });

  const near = (id: string, rank: ProximityRank): void => {
    for (const listener of surface.listeners) listener.onProximity(blockId(id), Option.some(rank));
  };

  const far = (id: string): void => {
    for (const listener of surface.listeners) listener.onProximity(blockId(id), Option.none());
  };

  const discover = (...blocks: Block[]): void => {
    for (const listener of surface.listeners) listener.onBlocks(blocks);
  };

  const detach = (...ids: string[]): void => {
    for (const listener of surface.listeners) listener.onDetached(ids.map(blockId));
  };

  const requests = (): BatchRequest[] =>
    translator.translate.mock.calls.map(([request]) => request);

  const sentMarkup = (): string[][] =>
    requests().map((request) => request.segments.map((segment) => segment.markup));

  const committed = (id: string) => surface.translations.get(id);

  return {
    surface,
    translator,
    detector,
    service,
    near,
    far,
    discover,
    detach,
    requests,
    sentMarkup,
    committed,
  };
}

function heldTranslator() {
  const releases: Array<() => void> = [];
  const arrivals: Array<() => void> = [];

  const translate: Translate = (request) =>
    new Promise((resolve) => {
      releases.push(() => resolve(french(request)));
      arrivals.shift()?.();
    });

  const nextRequest = (): Promise<void> =>
    new Promise((resolve) => {
      arrivals.push(resolve);
    });

  const releaseNext = (): void => {
    releases.shift()?.();
  };

  return { translate, nextRequest, releaseNext };
}

interface ControlledCall {
  request: BatchRequest;
  options: BatchTranslateOptions;
  finish: (result: Result<SegmentOutcome[], ProviderError>) => void;
}

function controlledTranslator() {
  const calls: ControlledCall[] = [];
  const arrivals: Array<() => void> = [];

  const translate: Translate = (request, options = {}) =>
    new Promise((finish) => {
      calls.push({ request, options, finish });
      arrivals.shift()?.();
    });

  const nextCall = (): Promise<void> =>
    new Promise((resolve) => {
      arrivals.push(resolve);
    });

  return { translate, calls, nextCall };
}

const streamedFrench = (id: string, markup: string): SegmentOutcome => ({
  id,
  status: "translated",
  markup: `fr ${markup}`,
  fromCache: false,
});

const ALPHA = paragraph("alpha", "Forks share code with upstream.");

const BETA = paragraph("beta", "A fork keeps its own history.");

const GAMMA = paragraph("gamma", "Pull requests flow back upstream.");

const DELTA = paragraph("delta", "Deleting a fork is permanent.");

const LONG_SENTENCE =
  "Forks share code with upstream, keep their own history and send pull requests back upstream.";

const LONG = paragraph("long", LONG_SENTENCE);

function virtualClock() {
  const sleepers: Array<{ at: number; wake: () => void }> = [];
  let now = 0;

  const pause: Pause = (ms) =>
    new Promise((wake) => {
      sleepers.push({ at: now + ms, wake });
    });

  const runUntil = async (idle: Promise<void>): Promise<void> => {
    let running = true;

    void idle.then(() => {
      running = false;
    });
    await flush();

    while (running) {
      const next = sleepers.sort((left, right) => left.at - right.at).shift();

      if (next === undefined) throw new Error("Nothing is left to wait for.");

      now = next.at;
      next.wake();
      await flush();
    }
  };

  return { pause, runUntil, now: () => now };
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

const sentBlocks = (calls: ControlledCall[]): string[][] =>
  calls.map((call) => call.request.segments.map((segment) => segment.markup));

const LINKED = block("linked", text("Read "), group(1, text("the docs")), text(" before forking."));

describe("page translation", () => {
  test("first_toggle_translates_visible_blocks_before_next_screen_blocks", async () => {
    const { service, near, sentMarkup, committed } = setup({
      blocks: [ALPHA, BETA, GAMMA],
      maxSegmentsPerRequest: 2,
    });

    await service.toggle.execute();
    near("alpha", 1);
    near("beta", 1);
    near("gamma", 0);
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([
      ["Pull requests flow back upstream."],
      ["Forks share code with upstream.", "A fork keeps its own history."],
    ]);
    expect(committed("gamma")).toEqual({
      blockId: GAMMA.id,
      kind: "structured",
      nodes: [text("fr Pull requests flow back upstream.")],
    });
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("far_blocks_dropped_from_the_queue_are_never_sent", async () => {
    const { service, near, far, sentMarkup, committed } = setup({ blocks: [ALPHA, BETA] });

    await service.toggle.execute();
    near("alpha", 0);
    near("beta", 1);
    far("beta");
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([["Forks share code with upstream."]]);
    expect(committed("beta")).toBeUndefined();
  });

  test("request_whose_blocks_all_scroll_far_is_cancelled_and_resent_when_they_come_back", async () => {
    const controlled = controlledTranslator();
    const { service, near, far, committed } = setup({
      blocks: [ALPHA],
      translate: controlled.translate,
    });
    await service.toggle.execute();
    const sent = controlled.nextCall();
    near("alpha", 0);
    await sent;

    far("alpha");
    const cancelled = controlled.calls[0]?.options.signal?.aborted;
    controlled.calls[0]?.finish(Result.fail(requestCancelled()));
    await flush();
    const resent = controlled.nextCall();
    near("alpha", 0);
    await resent;
    controlled.calls[1]?.finish(
      Result.ok([streamedFrench("0", "Forks share code with upstream.")]),
    );
    await service.status.whenIdle();

    expect(cancelled).toBe(true);
    expect(sentBlocks(controlled.calls)).toEqual([
      ["Forks share code with upstream."],
      ["Forks share code with upstream."],
    ]);
    expect(committed("alpha")).toEqual({
      blockId: ALPHA.id,
      kind: "structured",
      nodes: [text("fr Forks share code with upstream.")],
    });
  });

  test("the_reply_of_a_cancelled_request_that_still_arrives_is_not_written", async () => {
    const controlled = controlledTranslator();
    const { service, near, far, committed } = setup({
      blocks: [ALPHA],
      translate: controlled.translate,
    });
    await service.toggle.execute();
    const sent = controlled.nextCall();
    near("alpha", 0);
    await sent;

    far("alpha");
    controlled.calls[0]?.finish(
      Result.ok([streamedFrench("0", "Forks share code with upstream.")]),
    );
    await service.status.whenIdle();

    expect(committed("alpha")).toBeUndefined();
  });

  test("request_keeps_running_while_one_of_its_blocks_is_still_near", async () => {
    const controlled = controlledTranslator();
    const { service, near, far } = setup({
      blocks: [ALPHA, BETA],
      translate: controlled.translate,
    });
    await service.toggle.execute();
    const sent = controlled.nextCall();
    near("alpha", 0);
    near("beta", 0);
    await sent;

    far("alpha");
    const cancelled = controlled.calls[0]?.options.signal?.aborted;
    controlled.calls[0]?.finish(
      Result.ok([
        streamedFrench("0", "Forks share code with upstream."),
        streamedFrench("1", "A fork keeps its own history."),
      ]),
    );
    await service.status.whenIdle();

    expect(cancelled).toBe(false);
    expect(controlled.calls.length).toBe(1);
  });

  test("failed_block_that_scrolled_far_skips_its_fallback_until_it_comes_back", async () => {
    const controlled = controlledTranslator();
    const { service, near, far, committed } = setup({
      blocks: [LINKED, ALPHA],
      translate: controlled.translate,
    });
    await service.toggle.execute();
    const sent = controlled.nextCall();
    near("linked", 0);
    near("alpha", 0);
    await sent;

    far("linked");
    controlled.calls[0]?.finish(
      Result.ok([
        { id: "0", status: "failed", code: "PLACEHOLDER_LOST" },
        streamedFrench("1", "Forks share code with upstream."),
      ]),
    );
    await flush();
    const callsWhileFar = controlled.calls.length;
    const linkedWhileFar = committed("linked");
    const resent = controlled.nextCall();
    near("linked", 0);
    await resent;
    controlled.calls[1]?.finish(
      Result.ok([streamedFrench("0", "Read <g1>the docs</g1> before forking.")]),
    );
    await service.status.whenIdle();

    expect(callsWhileFar).toBe(1);
    expect(linkedWhileFar).toBeUndefined();
    expect(sentBlocks(controlled.calls)[1]).toEqual(["Read <g1>the docs</g1> before forking."]);
    expect(committed("linked")?.kind).toBe("structured");
  });

  test("second_toggle_shows_original_without_calling_the_translator", async () => {
    const { service, surface, translator, near } = setup({ blocks: [ALPHA] });
    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();
    surface.show("translated");

    await service.toggle.execute();
    await service.status.whenIdle();

    expect(service.status.state()).toEqual({ kind: "original" });
    expect(surface.view).toBe("original");
    expect(translator.translate).toHaveBeenCalledTimes(1);
  });

  test("retarget_applies_to_the_next_toggle_without_showing_the_old_language", async () => {
    const { service, surface, near, requests } = setup({ blocks: [ALPHA] });
    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();
    await service.toggle.execute();

    service.changeTarget.execute({ target: "es" });
    const toggled = service.toggle.execute();
    const shownBeforeAnswer = surface.translations.size;
    await toggled;
    await service.status.whenIdle();

    expect(shownBeforeAnswer).toBe(0);
    expect(requests().map((request) => request.target.value)).toEqual(["fr", "es"]);
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("pairs_follow_the_language_the_page_is_translated_into", async () => {
    const { surface, service } = setup({ blocks: [paragraph("a", "Forks share code.")] });

    service.changeView.execute({ bilingual: true });
    const first = surface.paired.map(({ value }) => value).toUndefined();
    service.changeTarget.execute({ target: "es" });
    const second = surface.paired.map(({ value }) => value).toUndefined();
    service.changeView.execute({ bilingual: false });

    expect([first, second, surface.paired.isNone()]).toEqual(["fr", "es", true]);
  });

  test("retarget_while_translated_translates_again_in_the_new_target", async () => {
    const { service, near, requests } = setup({ blocks: [ALPHA] });
    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();

    service.changeTarget.execute({ target: "es" });
    await service.status.whenIdle();

    expect(requests().map((request) => request.target.value)).toEqual(["fr", "es"]);
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  const answeredBy = (model: { name: string }): Translate =>
    translatedWith((markup) => `${model.name} ${markup}`);

  const quality = async (blocks: Block[]) => {
    const model = { name: "12b" };
    const page = setup({ blocks, translate: answeredBy(model) });

    await page.service.toggle.execute();
    page.near("alpha", 0);
    await page.service.status.whenIdle();

    return { ...page, model };
  };

  test.each<[string, (service: PageTranslation) => unknown]>([
    ["toggle", (service) => service.toggle.execute()],
    ["held_key", (service) => service.togglePassage.execute({ passageId: ALPHA.id.value })],
    ["menus", (service) => service.translateMenus.execute()],
  ])("after_an_outdated_translation_the_%s_shows_the_new_one", async (_gesture, ask) => {
    const { service, surface, model, near } = await quality([ALPHA]);

    await service.toggle.execute();
    model.name = "4b";
    service.outdate.execute();
    const kept = surface.translations.size;
    near("alpha", 0);
    await ask(service);
    await service.status.whenIdle();

    expect(kept).toBe(0);
    expect(surface.translations.get("alpha")).toMatchObject({
      nodes: [text("4b Forks share code with upstream.")],
    });
  });

  test("an_outdated_page_on_screen_is_asked_again_through_the_cache_and_never_shown_again", async () => {
    const { service, surface, model, near, far, requests } = await quality([ALPHA, BETA]);

    near("beta", 0);
    await service.status.whenIdle();
    far("beta");
    model.name = "4b";
    service.outdate.execute();
    await service.status.whenIdle();
    await service.toggle.execute();
    await service.toggle.execute();

    expect([...surface.translations.keys()]).toEqual(["alpha"]);
    expect(requests().map(({ cachePolicy }) => cachePolicy)).toEqual(["use", "use", "use"]);
  });

  test("a_page_never_translated_asks_nothing_when_outdated", async () => {
    const { service, translator } = setup({ blocks: [ALPHA] });

    service.outdate.execute();
    await service.status.whenIdle();

    expect(translator.translate).not.toHaveBeenCalled();
    expect(service.status.state()).toEqual({ kind: "original" });
  });

  test("a_closed_page_is_back_to_the_original_and_no_longer_watched", async () => {
    const { service, surface } = await quality([ALPHA]);

    service.close.execute();

    expect(service.status.state()).toEqual({ kind: "original" });
    expect(surface.view).toBe("original");
    expect(surface.listeners).toEqual([]);
  });

  test("third_toggle_shows_translated_without_calling_the_translator", async () => {
    const { service, surface, translator, near } = setup({ blocks: [ALPHA] });
    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();
    await service.toggle.execute();

    await service.toggle.execute();
    await service.status.whenIdle();

    expect(service.status.state()).toEqual({ kind: "translated" });
    expect(surface.view).toBe("translated");
    expect(translator.translate).toHaveBeenCalledTimes(1);
  });

  test("page_already_in_target_language_makes_zero_translator_calls_and_ends_translated", async () => {
    const { service, translator, near } = setup({
      blocks: [
        paragraph("un", "Un fork partage le code avec le dépôt amont."),
        paragraph("deux", "Supprimer un fork est définitif."),
      ],
      detect: () => Option.some(language("fr-FR")),
    });

    await service.toggle.execute();
    near("un", 0);
    near("deux", 1);
    await service.status.whenIdle();

    expect(translator.translate).not.toHaveBeenCalled();
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("mixed_page_sends_only_non_target_blocks", async () => {
    const { service, near, sentMarkup, committed } = setup({
      blocks: [ALPHA, paragraph("deux", "Supprimer un fork est définitif.")],
      detect: (input) => Option.some(language(input.startsWith("Supprimer") ? "fr" : "en")),
    });

    await service.toggle.execute();
    near("alpha", 0);
    near("deux", 0);
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([["Forks share code with upstream."]]);
    expect(committed("deux")).toBeUndefined();
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("a_block_in_another_language_than_the_page_is_sent_with_its_own_language", async () => {
    const german = "Das Projekt wurde im Jahr 1998 von einer kleinen Gruppe gegründet.";
    const { service, near, requests, committed } = setup({
      blocks: [
        paragraph("a", "The project is maintained by volunteers around the world."),
        paragraph("b", german),
        { ...paragraph("c", "Hola a todos"), language: Option.some(language("es")) },
        paragraph("d", "Ein kurzer Satz"),
      ],
      detect: (input) =>
        Option.some(language(/Das|Ein/u.test(input) ? "de" : /Hola/u.test(input) ? "es" : "en")),
    });

    await service.toggle.execute();
    for (const id of ["a", "b", "c", "d"]) near(id, 0);
    await service.status.whenIdle();

    const sent = requests().map(({ source, segments }) => [
      source.toUndefined()?.value,
      segments.length,
    ]);
    expect(sent).toEqual([
      ["en", 2],
      ["de", 1],
      ["es", 1],
    ]);
    expect(committed("b")).toBeDefined();
    expect(committed("d")).toBeDefined();
  });

  test("a_short_request_carries_its_section_and_previous_sentence_a_long_one_does_not", async () => {
    const { surface, service, near, requests } = setup({
      blocks: [paragraph("a", "Raise the bow slowly."), paragraph("b", "A long text. ".repeat(30))],
      maxSegmentsPerRequest: 1,
      firstRequestSegments: 1,
    });
    const surroundings = { section: "Archery", previous: "Stand sideways to the target." };
    surface.surroundings.set("a", surroundings);
    surface.surroundings.set("b", surroundings);

    await service.toggle.execute();
    near("a", 0);
    near("b", 0);
    await service.status.whenIdle();

    expect(requests().map((request) => request.surroundings)).toEqual([surroundings, undefined]);
  });

  test("a_request_of_menus_never_carries_their_surroundings", async () => {
    const { surface, service, near, requests } = setup({ blocks: [menu("docs", "Docs")] });
    surface.surroundings.set("docs", { section: "Help improve this site", previous: "" });

    await service.toggle.execute();
    near("docs", 0);
    await service.status.whenIdle();

    expect(requests().map((request) => request.surroundings)).toEqual([undefined]);
  });

  test("short_block_in_target_language_is_still_sent", async () => {
    const { service, near, sentMarkup } = setup({
      blocks: [paragraph("oui", "Oui.")],
      detect: () => Option.some(language("fr")),
    });

    await service.toggle.execute();
    near("oui", 0);
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([["Oui."]]);
  });

  test("short_text_never_calls_the_detector_and_a_declared_target_language_is_not_sent", async () => {
    const french = Option.some(language("fr"));
    const { service, near, sentMarkup, detector } = setup({
      blocks: [
        paragraph("oui", "Oui."),
        { ...paragraph("declared", "Bonjour"), language: french },
        { ...paragraph("mislabelled", "Forks share code with upstream."), language: french },
        { ...paragraph("unsure", "Fjord, Lac, Mont, Val"), language: french },
      ],
      detect: (input) => (input.startsWith("Forks") ? Option.some(language("en")) : Option.none()),
    });

    await service.toggle.execute();
    for (const id of ["oui", "declared", "mislabelled", "unsure"]) near(id, 0);
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([["Oui.", "Forks share code with upstream."]]);
    expect(detector.detect.mock.calls.map(([input]) => input)).toEqual([
      "Forks share code with upstream.",
      "Fjord, Lac, Mont, Val",
    ]);
  });

  test("text_with_nothing_to_translate_is_neither_sent_nor_counted_nor_missing", async () => {
    const { service, near, sentMarkup, committed } = setup({
      blocks: [paragraph("file", "README.md"), paragraph("stars", "191k"), ALPHA],
      translate: translatedWith(() => undefined),
    });
    const totals: number[] = [];

    await service.toggle.execute();
    service.status.subscribe((state) => {
      if (state.kind === "translating" && state.progress) totals.push(state.progress.total);
    });
    for (const id of ["file", "stars", "alpha"]) near(id, 0);
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([["Forks share code with upstream."]]);
    expect(service.status.state()).toEqual({ kind: "translated", untranslated: 1 });
    expect(totals).toEqual([1]);
    expect(committed("file")).toBeUndefined();
  });

  test("a_page_with_nothing_to_translate_ends_translated_and_leaves_no_text_out", async () => {
    const { service, near, translator } = setup({
      blocks: [paragraph("file", "README.md"), never("version", "v1.2.3")],
    });

    await service.toggle.execute();
    near("file", 0);
    near("version", 0);
    await service.status.whenIdle();

    expect(translator.translate).not.toHaveBeenCalled();
    expect(service.status.state()).toEqual({ kind: "translated" });
    expect(service.status.leavesTextOut()).toBe(false);
  });

  test("a_word_of_the_old_target_is_sent_after_a_change_of_target", async () => {
    const { service, near, sentMarkup } = setup({ blocks: [paragraph("reply", "Répondre")] });

    await service.toggle.execute();
    near("reply", 0);
    await service.status.whenIdle();
    const before = sentMarkup();
    service.changeTarget.execute({ target: "de" });
    await service.status.whenIdle();

    expect(before).toEqual([]);
    expect(sentMarkup()).toEqual([["Répondre"]]);
  });

  test("the_repair_piece_by_piece_leaves_out_the_pieces_with_nothing_to_translate", async () => {
    const { service, near, sentMarkup, committed } = setup({
      blocks: [block("mixed", text("See "), group(1, text("README.md")), text(" then fork."))],
      translate: translatedWith((markup) => (markup.includes("<") ? undefined : `fr ${markup}`)),
    });

    await service.toggle.execute();
    near("mixed", 0);
    await service.status.whenIdle();

    expect(sentMarkup().at(-1)).toEqual(["See", "then fork."]);
    expect(committed("mixed")).toMatchObject({
      texts: ["fr See ", "README.md", " fr then fork."],
    });
  });

  test("a_segment_too_long_for_the_model_falls_back_to_text_slots", async () => {
    const { service, near, sentMarkup, committed } = setup({
      blocks: [LINKED],
      translate: translatedWith((markup) => (markup.includes("<") ? undefined : `fr ${markup}`)),
    });

    await service.toggle.execute();
    near("linked", 0);
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([
      ["Read <g1>the docs</g1> before forking."],
      ["Read", "the docs", "before forking."],
    ]);
    expect(committed("linked")).toEqual({
      blockId: LINKED.id,
      kind: "text-slots",
      texts: ["fr Read ", "fr the docs", " fr before forking."],
    });
  });

  test("a_segment_the_model_refused_is_never_cut_into_words_without_their_sentence", async () => {
    const { service, near, requests, committed } = setup({
      blocks: [LINKED],
      translate: async () =>
        Result.ok([{ id: "0", status: "failed", code: "RESPONSE_MISSING_SEGMENT" }]),
    });

    await service.toggle.execute();
    near("linked", 0);
    await service.status.whenIdle();

    expect(requests()).toHaveLength(1);
    expect(committed("linked")).toBeUndefined();
    expect(service.status.state()).toEqual({ kind: "translated", untranslated: 1 });
  });

  test("a_paragraph_translated_piece_by_piece_loses_no_space_when_its_marks_move", async () => {
    const cairns = block(
      "cairns",
      text("In the "),
      group(1, text("modern era")),
      text(", cairns are landmarks and "),
      group(2, text("trail markers")),
      text(". They vary."),
    );
    const answers = new Map([
      ["In the", "Dans la"],
      ["modern era", "période moderne,"],
      [", cairns are landmarks and", "les cairns sont des repères et"],
      ["trail markers", "des balises de sentiers."],
      [". They vary.", "Ils varient."],
    ]);
    const { service, near, committed } = setup({
      blocks: [cairns],
      translate: translatedWith((markup) => answers.get(markup)),
    });

    await service.toggle.execute();
    near("cairns", 0);
    await service.status.whenIdle();
    const translation = committed("cairns");

    expect(translation?.kind === "text-slots" && translation.texts.join("")).toBe(
      "Dans la période moderne, les cairns sont des repères et des balises de sentiers. Ils varient.",
    );
  });

  test("single_text_next_to_a_link_without_text_falls_back_to_the_bare_text", async () => {
    const guide = block("guide", text("Read the guide "), group(1, { kind: "atom", key: 2 }));
    const { service, near, sentMarkup, committed } = setup({
      blocks: [guide],
      translate: translatedWith((markup) => (markup.includes("<") ? undefined : `fr ${markup}`)),
    });

    await service.toggle.execute();
    near("guide", 0);
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([["Read the guide <g1><x2/></g1>"], ["Read the guide"]]);
    expect(committed("guide")).toEqual({
      blockId: guide.id,
      kind: "text-slots",
      texts: ["fr Read the guide "],
    });
  });

  test("text_already_sent_without_markup_is_not_sent_again", async () => {
    const button = block("button", { kind: "atom", key: 1 }, group(2, text("Fork a repo")));
    const { service, near, requests } = setup({
      blocks: [button],
      translate: translatedWith(() => undefined),
    });

    await service.toggle.execute();
    near("button", 0);
    await service.status.whenIdle();

    expect(requests()).toHaveLength(1);
  });

  test("failed_text_slots_leave_the_block_original_and_counted", async () => {
    const { service, near, requests, committed } = setup({
      blocks: [LINKED],
      translate: translatedWith(() => undefined),
    });

    await service.toggle.execute();
    near("linked", 0);
    await service.status.whenIdle();
    near("linked", 0);
    await service.status.whenIdle();

    expect(requests()).toHaveLength(2);
    expect(committed("linked")).toBeUndefined();
    expect(service.status.state()).toEqual({ kind: "translated", untranslated: 1 });
  });

  test("menus_and_next_screen_wait_for_visible_content_and_its_fallback", async () => {
    const control = controlledTranslator();
    const linkFails = translatedWith((markup) =>
      markup.includes("<") ? undefined : `fr ${markup}`,
    );
    const { service, near, committed } = setup({
      blocks: [LINKED, menu("navbar", "Pricing"), ALPHA, BETA],
      translate: control.translate,
      maxSegmentsPerRequest: 3,
      firstRequestSegments: 1,
    });
    const finish = async (index: number): Promise<void> => {
      const call = control.calls[index];

      if (call !== undefined) call.finish(await linkFails(call.request));
      await flush();
    };

    await service.toggle.execute();
    const arrived = control.nextCall();
    near("linked", 0);
    near("navbar", 0);
    near("alpha", 1);
    near("beta", 1);
    await arrived;
    await flush();
    const whileVisibleInFlight = control.calls.length;
    await finish(0);
    const whileFallbackInFlight = sentBlocks(control.calls);
    await finish(1);
    await finish(2);
    await finish(3);
    await service.status.whenIdle();

    expect(whileVisibleInFlight).toBe(1);
    expect(whileFallbackInFlight).toEqual([
      ["Read <g1>the docs</g1> before forking."],
      ["Read", "the docs", "before forking."],
    ]);
    expect(sentBlocks(control.calls).slice(2)).toEqual([
      ["Forks share code with upstream.", "A fork keeps its own history."],
      ["Pricing"],
    ]);
    expect(committed("linked")).toEqual({
      blockId: LINKED.id,
      kind: "text-slots",
      texts: ["fr Read ", "fr the docs", " fr before forking."],
    });
  });

  test("blocks_discovered_after_translation_are_translated_without_a_new_toggle", async () => {
    const { service, near, discover, committed } = setup({ blocks: [ALPHA] });
    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();

    discover(BETA);
    near("beta", 0);
    await service.status.whenIdle();

    expect(committed("beta")).toEqual({
      blockId: BETA.id,
      kind: "structured",
      nodes: [text("fr A fork keeps its own history.")],
    });
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("retranslate_sends_refresh_policy_and_resends_all_ranked_blocks", async () => {
    const { service, near, far, requests, committed } = setup({ blocks: [ALPHA, BETA, GAMMA] });
    await service.toggle.execute();
    near("alpha", 0);
    near("beta", 1);
    near("gamma", 1);
    await service.status.whenIdle();
    far("gamma");

    await service.retranslate.execute();
    await service.status.whenIdle();

    const refreshed = requests().filter((request) => request.cachePolicy === "refresh");
    expect(refreshed.map((request) => request.segments.map((segment) => segment.markup))).toEqual([
      ["Forks share code with upstream."],
      ["A fork keeps its own history."],
    ]);
    expect(committed("alpha")).toEqual({
      blockId: ALPHA.id,
      kind: "structured",
      nodes: [text("fresh Forks share code with upstream.")],
    });
    expect(committed("gamma")).toEqual({
      blockId: GAMMA.id,
      kind: "structured",
      nodes: [text("fr Pull requests flow back upstream.")],
    });
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("block_discovered_after_a_retranslate_uses_the_cache", async () => {
    const { service, near, discover, requests, committed } = setup({ blocks: [ALPHA] });
    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();
    await service.retranslate.execute();
    await service.status.whenIdle();

    discover(BETA);
    near("beta", 0);
    await service.status.whenIdle();

    expect(requests().map((request) => request.cachePolicy)).toEqual(["use", "refresh", "use"]);
    expect(committed("beta")).toEqual({
      blockId: BETA.id,
      kind: "structured",
      nodes: [text("fr A fork keeps its own history.")],
    });
  });

  test("blocks_after_a_client_side_navigation_carry_the_new_brief_and_source", async () => {
    const japanese = language("ja");
    const { service, surface, near, discover, requests } = setup({
      blocks: [ALPHA],
      detect: (input) => (input.startsWith("フォーク") ? Option.some(japanese) : Option.none()),
    });
    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();

    surface.brief = {
      kind: "page",
      host: "github.com",
      url: "https://github.com/ja/about-forks",
      title: "フォークについて",
      description: "",
      headings: ["フォークについて"],
      sourceLanguage: Option.none(),
    };
    discover(BETA);
    near("beta", 0);
    await service.status.whenIdle();

    const last = requests().at(-1);
    expect(last?.brief).toMatchObject({ title: "フォークについて" });
    expect(last?.source.map((code) => code.value).unwrapOr("")).toBe("ja");
  });

  test("block_appended_to_a_translated_page_keeps_the_session_brief_and_source", async () => {
    const { service, surface, near, discover, detector, requests } = setup({
      blocks: [ALPHA],
      brief: { ...brief, sourceLanguage: Option.none() },
      detect: (input) =>
        input.startsWith("fr ") ? Option.some(target) : Option.some(language("en")),
    });
    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();
    const detectionsBefore = detector.detect.mock.calls.length;

    surface.brief = { ...surface.brief, headings: ["fr About forks"] };
    discover(BETA);
    near("beta", 0);
    await service.status.whenIdle();

    const last = requests().at(-1);
    expect(last?.brief).toMatchObject({ headings: ["About forks"] });
    expect(last?.source.map((code) => code.value).unwrapOr("")).toBe("en");
    expect(detector.detect.mock.calls.length - detectionsBefore).toBe(1);
  });

  test("provider_forbidden_sets_error_state_with_the_error_and_stops_pumping", async () => {
    const { service, near, translator, surface } = setup({
      blocks: [ALPHA, BETA, GAMMA],
      translate: async () => Result.fail(forbidden),
      maxSegmentsPerRequest: 1,
    });

    await service.toggle.execute();
    near("alpha", 0);
    near("beta", 0);
    near("gamma", 0);
    await service.status.whenIdle();

    expect(service.status.state()).toEqual({ kind: "error", error: forbidden });
    expect(translator.translate).toHaveBeenCalledTimes(1);
    expect(surface.translations.size).toBe(0);
  });

  test("toggle_from_error_retries", async () => {
    const { service, near, translator, committed } = setup({ blocks: [ALPHA, BETA] });
    translator.translate.mockImplementationOnce(async () => Result.fail(forbidden));
    await service.toggle.execute();
    near("alpha", 0);
    near("beta", 0);
    await service.status.whenIdle();

    await service.toggle.execute();
    await service.status.whenIdle();

    expect(service.status.state()).toEqual({ kind: "translated" });
    expect(committed("alpha")).toBeDefined();
    expect(committed("beta")).toBeDefined();
  });

  test("request_never_exceeds_maxSegmentsPerRequest", async () => {
    const wide = block(
      "wide",
      group(1, text("Fork")),
      text(" or "),
      group(2, text("clone")),
      text(" the repository."),
    );
    const { service, near, sentMarkup, committed } = setup({
      blocks: [ALPHA, BETA, GAMMA, DELTA, wide],
      translate: translatedWith((markup) => (markup.includes("<") ? undefined : `fr ${markup}`)),
      maxSegmentsPerRequest: 2,
    });

    await service.toggle.execute();
    for (const id of ["alpha", "beta", "gamma", "delta", "wide"]) near(id, 0);
    await service.status.whenIdle();

    const sizes = sentMarkup().map((segments) => segments.length);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(2);
    expect(sentMarkup().flat()).toHaveLength(9);
    expect(committed("wide")).toEqual({
      blockId: wide.id,
      kind: "text-slots",
      texts: ["fr Fork", " fr or ", "fr clone", " fr the repository."],
    });
  });

  test("rejected_translator_sets_unreachable_error_and_toggle_recovers", async () => {
    const { service, near, translator, committed } = setup({ blocks: [ALPHA] });
    translator.translate.mockImplementation(async () => {
      throw new Error("Extension context invalidated.");
    });
    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();
    const failed = service.status.state();
    translator.translate.mockImplementation(french);

    await service.toggle.execute();
    await service.status.whenIdle();

    expect(failed).toEqual({
      kind: "error",
      error: {
        code: "PROVIDER_UNREACHABLE",
        message: expect.stringContaining("Extension context invalidated."),
      },
    });
    expect(committed("alpha")).toBeDefined();
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("rejected_detector_sets_unreachable_error", async () => {
    const { service, near, translator } = setup({
      blocks: [ALPHA],
      detect: () => {
        throw new Error("Detector unavailable.");
      },
    });

    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();

    expect(service.status.state()).toEqual({
      kind: "error",
      error: { code: "PROVIDER_UNREACHABLE", message: expect.stringContaining("Detector") },
    });
    expect(translator.translate).not.toHaveBeenCalled();
  });

  test("empty_page_ends_translated_without_translator_calls", async () => {
    const { service, translator } = setup({ blocks: [] });

    await service.toggle.execute();
    await service.status.whenIdle();

    expect(service.status.state()).toEqual({ kind: "translated" });
    expect(translator.translate).not.toHaveBeenCalled();
  });

  test("page_whose_blocks_are_all_far_ends_translated_without_translator_calls", async () => {
    const { service, far, translator } = setup({ blocks: [ALPHA, BETA] });

    await service.toggle.execute();
    far("alpha");
    far("beta");
    await service.status.whenIdle();

    expect(service.status.state()).toEqual({ kind: "translated" });
    expect(translator.translate).not.toHaveBeenCalled();
  });

  test("page_stays_translating_until_every_block_has_a_proximity_report", async () => {
    const { service, near } = setup({ blocks: [ALPHA, BETA] });

    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();

    expect(service.status.state().kind).toBe("translating");
  });

  test("toggle_to_original_during_a_request_commits_nothing", async () => {
    const held = heldTranslator();
    const { service, surface, near } = setup({ blocks: [ALPHA], translate: held.translate });
    await service.toggle.execute();
    const requested = held.nextRequest();
    near("alpha", 0);
    await requested;

    await service.toggle.execute();
    held.releaseNext();
    await service.status.whenIdle();

    expect(surface.translations.size).toBe(0);
    expect(surface.view).toBe("original");
    expect(service.status.state()).toEqual({ kind: "original" });
  });

  test("retranslate_during_a_request_discards_the_stale_response", async () => {
    const held = heldTranslator();
    const { service, near, requests, committed } = setup({
      blocks: [ALPHA],
      translate: held.translate,
    });
    await service.toggle.execute();
    const stale = held.nextRequest();
    near("alpha", 0);
    await stale;

    const fresh = held.nextRequest();
    await service.retranslate.execute();
    held.releaseNext();
    await fresh;
    held.releaseNext();
    await service.status.whenIdle();

    expect(requests().map((request) => request.cachePolicy)).toEqual(["use", "refresh"]);
    expect(committed("alpha")).toEqual({
      blockId: ALPHA.id,
      kind: "structured",
      nodes: [text("fresh Forks share code with upstream.")],
    });
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("toggle_to_original_then_immediate_retranslate_ends_translated", async () => {
    const { service, near, committed } = setup({ blocks: [ALPHA] });
    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();

    const toggled = service.toggle.execute();
    const retranslated = service.retranslate.execute();
    await Promise.all([toggled, retranslated]);
    await service.status.whenIdle();

    expect(committed("alpha")).toEqual({
      blockId: ALPHA.id,
      kind: "structured",
      nodes: [text("fresh Forks share code with upstream.")],
    });
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("first_toggle_then_immediate_retranslate_ends_translated_with_refresh", async () => {
    const { service, near, requests, committed } = setup({ blocks: [ALPHA] });

    const toggled = service.toggle.execute();
    const retranslated = service.retranslate.execute();
    await Promise.all([toggled, retranslated]);
    near("alpha", 0);
    await service.status.whenIdle();

    expect(requests().map((request) => request.cachePolicy)).toEqual(["refresh"]);
    expect(committed("alpha")).toEqual({
      blockId: ALPHA.id,
      kind: "structured",
      nodes: [text("fresh Forks share code with upstream.")],
    });
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("toggle_then_retranslate_during_a_request_discards_the_stale_response", async () => {
    const held = heldTranslator();
    const { service, surface, near, requests, committed } = setup({
      blocks: [ALPHA],
      translate: held.translate,
    });
    await service.toggle.execute();
    const stale = held.nextRequest();
    near("alpha", 0);
    await stale;

    const fresh = held.nextRequest();
    await service.toggle.execute();
    await service.retranslate.execute();
    held.releaseNext();
    await fresh;
    held.releaseNext();
    await service.status.whenIdle();

    expect(requests().map((request) => request.cachePolicy)).toEqual(["use", "refresh"]);
    expect(committed("alpha")).toEqual({
      blockId: ALPHA.id,
      kind: "structured",
      nodes: [text("fresh Forks share code with upstream.")],
    });
    expect(surface.translations.size).toBe(1);
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("detached_block_rediscovered_is_translated_again", async () => {
    const { service, surface, near, discover, sentMarkup, committed } = setup({ blocks: [ALPHA] });
    spyOn(surface, "commit").mockImplementationOnce(() => Result.fail({ code: "BLOCK_DETACHED" }));
    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();

    discover(ALPHA);
    near("alpha", 0);
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([
      ["Forks share code with upstream."],
      ["Forks share code with upstream."],
    ]);
    expect(committed("alpha")).toEqual({
      blockId: ALPHA.id,
      kind: "structured",
      nodes: [text("fr Forks share code with upstream.")],
    });
  });

  test("zero_max_segments_still_sends_one_block_per_request_and_ends", async () => {
    const { service, near, sentMarkup } = setup({
      blocks: [ALPHA, BETA],
      maxSegmentsPerRequest: 0,
    });

    await service.toggle.execute();
    near("alpha", 0);
    near("beta", 0);
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([
      ["A fork keeps its own history."],
      ["Forks share code with upstream."],
    ]);
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("page_detector_throwing_synchronously_sets_unreachable_error", async () => {
    const { service, detector } = setup({
      blocks: [ALPHA],
      brief: { ...brief, sourceLanguage: Option.none() },
    });
    detector.detect.mockImplementationOnce(() => {
      throw new Error("Detector crashed.");
    });

    await service.toggle.execute();
    await service.status.whenIdle();

    expect(service.status.state()).toEqual({
      kind: "error",
      error: {
        code: "PROVIDER_UNREACHABLE",
        message: expect.stringContaining("Detector crashed."),
      },
    });
  });

  test("first_request_holds_at_most_firstRequestSegments_rank_zero_blocks", async () => {
    const { service, near, sentMarkup } = setup({
      blocks: [ALPHA, BETA, GAMMA, DELTA],
      firstRequestSegments: 2,
    });

    await service.toggle.execute();
    near("delta", 1);
    near("alpha", 0);
    near("beta", 0);
    near("gamma", 0);
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([
      ["Forks share code with upstream.", "A fork keeps its own history."],
      ["Pull requests flow back upstream."],
      ["Deleting a fork is permanent."],
    ]);
  });

  test("next_request_is_sent_once_the_first_request_streams_its_first_outcome", async () => {
    const control = controlledTranslator();
    const { service, near } = setup({
      blocks: [ALPHA, BETA, GAMMA, DELTA],
      translate: control.translate,
      firstRequestSegments: 2,
    });
    await service.toggle.execute();
    const arrived = control.nextCall();

    for (const id of ["alpha", "beta", "gamma", "delta"]) near(id, 0);

    await arrived;
    await flush();
    const beforeStreaming = control.calls.length;
    const [first] = control.calls;
    const beta = streamedFrench("0", "A fork keeps its own history.");
    const delta = streamedFrench("1", "Deleting a fork is permanent.");
    first?.options.onOutcome?.(beta);
    await flush();
    const afterStreaming = sentBlocks(control.calls);
    first?.finish(Result.ok([beta, delta]));
    control.calls[1]?.finish(
      Result.ok([
        streamedFrench("0", "Forks share code with upstream."),
        streamedFrench("1", "Pull requests flow back upstream."),
      ]),
    );
    await service.status.whenIdle();

    expect(beforeStreaming).toBe(1);
    expect(afterStreaming).toEqual([
      ["A fork keeps its own history.", "Deleting a fork is permanent."],
      ["Forks share code with upstream.", "Pull requests flow back upstream."],
    ]);
  });

  test("first_request_takes_main_text_before_visible_menus", async () => {
    const { service, near, sentMarkup } = setup({
      blocks: [menu("navbar", "Pricing"), menu("search", "Search docs"), ALPHA, BETA, GAMMA],
      firstRequestSegments: 2,
    });

    await service.toggle.execute();

    for (const id of ["navbar", "search", "alpha", "beta"]) near(id, 0);

    near("gamma", 1);
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([
      ["Forks share code with upstream.", "A fork keeps its own history."],
      ["Pull requests flow back upstream."],
      ["Pricing", "Search docs"],
    ]);
  });

  test("main_text_of_the_next_screen_goes_before_visible_menus", async () => {
    const { service, near, sentMarkup } = setup({
      blocks: [menu("navbar", "Pricing"), menu("search", "Search docs"), GAMMA],
      firstRequestSegments: 1,
      maxSegmentsPerRequest: 1,
      concurrency: () => Option.some(2),
    });

    await service.toggle.execute();

    near("navbar", 0);
    near("search", 0);
    near("gamma", 1);
    await service.status.whenIdle();

    expect(sentMarkup()[0]).toEqual(["Pull requests flow back upstream."]);
  });

  test("menus_wait_until_no_text_is_queued_then_use_the_free_places", async () => {
    const control = controlledTranslator();
    const { service, near } = setup({
      blocks: [menu("navbar", "Pricing"), side("info", "Updated last week"), ALPHA],
      translate: control.translate,
      firstRequestSegments: 1,
      concurrency: () => Option.some(4),
    });

    await service.toggle.execute();
    near("navbar", 0);
    near("info", 1);
    near("alpha", 0);
    await flush();
    const whileMainTextIsInFlight = sentBlocks(control.calls);
    const first = control.calls[0];

    if (first !== undefined) first.finish(await french(first.request));
    await flush();

    expect(whileMainTextIsInFlight).toEqual([["Forks share code with upstream."]]);
    expect(sentBlocks(control.calls).slice(1)).toEqual([["Updated last week"], ["Pricing"]]);
  });

  test("requests_ahead_give_their_place_to_main_text_that_comes_on_screen", async () => {
    const control = controlledTranslator();
    const { service, near } = setup({
      blocks: [ALPHA, BETA, GAMMA],
      translate: control.translate,
      maxSegmentsPerRequest: 1,
      firstRequestSegments: 1,
      concurrency: () => Option.none(),
      maxConcurrency: 1,
    });

    await service.toggle.execute();
    near("alpha", 1);
    near("beta", 1);
    await flush();
    near("gamma", 0);
    const ahead = control.calls.map(({ options }) => options.signal?.aborted);
    for (const call of control.calls) call.finish(Result.fail(requestCancelled()));
    await flush();

    expect(ahead).toEqual([true, true]);
    expect(sentBlocks(control.calls).slice(2)).toEqual([["Pull requests flow back upstream."]]);
  });

  test("menus_give_their_place_once_then_are_finished_however_much_text_arrives", async () => {
    const control = controlledTranslator();
    const { service, near, discover, committed } = setup({
      blocks: [menu("navbar", "Pricing"), menu("search", "Search docs")],
      translate: control.translate,
    });
    const textArrives = async (id: string): Promise<void> => {
      discover(paragraph(id, `Message ${id}`));
      near(id, 0);
      await flush();
    };
    const finish = async (index: number): Promise<void> => {
      const call = control.calls[index];

      if (call !== undefined)
        call.finish(
          call.options.signal?.aborted
            ? Result.fail(requestCancelled())
            : await french(call.request),
        );

      await flush();
    };

    await service.toggle.execute();
    near("navbar", 0);
    near("search", 0);
    await flush();
    await textArrives("one");
    await finish(0);
    await finish(1);
    await textArrives("two");
    await textArrives("three");
    const cut = control.calls.map(({ options }) => options.signal?.aborted);
    await finish(2);

    expect(sentBlocks(control.calls).slice(0, 3)).toEqual([
      ["Pricing", "Search docs"],
      ["Message one"],
      ["Pricing", "Search docs"],
    ]);
    expect(cut.slice(0, 3)).toEqual([true, false, false]);
    expect([committed("navbar"), committed("search")]).not.toContain(undefined);
  });

  test("a_menu_translation_on_screen_is_not_taken_back_when_text_arrives", async () => {
    const control = controlledTranslator();
    const { service, near, committed } = setup({
      blocks: [menu("navbar", "Pricing"), menu("search", "Search docs"), ALPHA, BETA],
      translate: control.translate,
    });

    await service.toggle.execute();
    near("navbar", 0);
    near("search", 0);
    await flush();
    control.calls[0]?.options.onOutcome?.(streamedFrench("0", "Pricing"));
    near("alpha", 0);
    await flush();
    near("beta", 0);
    await flush();

    expect(control.calls[0]?.options.signal?.aborted).toBe(false);
    expect(committed("navbar")).toBeDefined();
  });

  test("a_free_place_leaves_the_requests_ahead_alone", async () => {
    const control = controlledTranslator();
    const { service, near } = setup({
      blocks: [ALPHA, GAMMA],
      translate: control.translate,
      concurrency: () => Option.none(),
      maxConcurrency: 2,
    });

    await service.toggle.execute();
    near("alpha", 1);
    await flush();
    near("gamma", 0);
    await flush();

    expect(control.calls[0]?.options.signal?.aborted).toBe(false);
    expect(sentBlocks(control.calls).at(1)).toEqual(["Pull requests flow back upstream."]);
  });

  test("text_left_out_on_purpose_is_neither_sent_nor_missing_nor_in_the_progress", async () => {
    const { service, near, sentMarkup } = setup({ blocks: [never("tabs", "Issues"), ALPHA, BETA] });
    const states: ViewState[] = [];

    service.status.subscribe((state) => states.push(state));
    await service.toggle.execute();
    near("tabs", 0);
    near("alpha", 0);
    await service.status.whenIdle();
    near("beta", 0);
    await service.status.whenIdle();

    expect(sentMarkup().flat()).not.toContain("Issues");
    expect(states).toContainEqual({ kind: "translating", progress: { done: 1, total: 1 } });
    expect(service.status.state()).toEqual({ kind: "translated" });
    expect(service.status.leavesTextOut()).toBe(true);
  });

  test("asking_for_the_menus_translates_them_on_this_page_only", async () => {
    const { service, surface, near, discover, sentMarkup, committed } = setup({
      blocks: [never("tabs", "Issues"), ALPHA],
    });

    await service.toggle.execute();
    near("tabs", 0);
    near("alpha", 0);
    await service.status.whenIdle();
    await service.translateMenus.execute();
    await service.status.whenIdle();
    const leftOut = service.status.leavesTextOut();
    surface.brief = { ...brief, url: "https://github.com/another-page" };
    discover(never("other-tabs", "Actions"));
    near("other-tabs", 0);
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([["Forks share code with upstream."], ["Issues"]]);
    expect(committed("tabs")).toBeDefined();
    expect(leftOut).toBe(false);
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("streamed_outcome_is_committed_before_the_request_ends_and_not_twice", async () => {
    const control = controlledTranslator();
    const { service, surface, near, committed } = setup({
      blocks: [ALPHA, BETA],
      translate: control.translate,
    });
    const commit = spyOn(surface, "commit");
    await service.toggle.execute();
    const arrived = control.nextCall();
    near("alpha", 0);
    near("beta", 0);
    await arrived;
    const [call] = control.calls;
    const alpha = streamedFrench("0", "Forks share code with upstream.");
    const beta = streamedFrench("1", "A fork keeps its own history.");

    call?.options.onOutcome?.(alpha);
    const streamed = committed("alpha");
    call?.finish(Result.ok([alpha, beta]));
    await service.status.whenIdle();

    expect(streamed).toEqual({
      blockId: ALPHA.id,
      kind: "structured",
      nodes: [text("fr Forks share code with upstream.")],
    });
    expect(commit).toHaveBeenCalledTimes(2);
    expect(committed("beta")).toBeDefined();
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  const draftedPage = async () => {
    const controlled = controlledTranslator();
    const page = setup({ blocks: [ALPHA, BETA], translate: controlled.translate });

    await page.service.toggle.execute();
    const sent = controlled.nextCall();
    page.near("alpha", 0);
    page.near("beta", 1);
    await sent;

    const send = (id: string, markup: string) =>
      controlled.calls[0]?.options.onDraft?.({ id, status: "written", markup });

    return { ...page, controlled, send };
  };

  test("draft_shows_on_the_screen_then_the_outcome_takes_its_place", async () => {
    const { service, committed, controlled, send } = await draftedPage();
    const alpha = streamedFrench("0", "Forks share code with upstream.");

    send("0", "fr Forks share code");
    const drafted = committed("alpha");
    const progress = service.status.state();
    controlled.calls[0]?.finish(Result.ok([alpha]));
    await flush();

    expect(drafted).toMatchObject({ nodes: [text("fr Forks share code")] });
    expect(progress).toEqual({ kind: "translating" });
    expect(committed("alpha")).toMatchObject({
      nodes: [text("fr Forks share code with upstream.")],
    });
  });

  test("draft_of_a_block_out_of_the_screen_is_left_out", async () => {
    const { committed, controlled, send, far, near } = await draftedPage();

    near("alpha", 1);
    send("0", "fr Forks");
    far("alpha");

    expect(controlled.calls[0]?.request.segments).toHaveLength(1);
    expect(committed("alpha")).toBeUndefined();
  });

  test("draft_withdrawn_failed_or_cancelled_gives_the_original_back", async () => {
    const withdrawn = await draftedPage();
    withdrawn.send("0", "fr Forks");
    withdrawn.controlled.calls[0]?.options.onDraft?.({ id: "0", status: "withdrawn" });

    const failed = await draftedPage();
    failed.send("0", "fr Forks");
    failed.controlled.calls[0]?.finish(Result.fail(forbidden));
    await flush();

    const cancelled = await draftedPage();
    cancelled.send("0", "fr Forks");
    await cancelled.service.toggle.execute();
    cancelled.controlled.calls[0]?.finish(Result.fail(requestCancelled()));
    await flush();

    for (const { committed } of [withdrawn, failed, cancelled])
      expect(committed("alpha")).toBeUndefined();
  });

  test("streamed_translation_that_ends_failed_gives_way_to_the_original", async () => {
    const controlled = controlledTranslator();
    const { service, near, committed } = setup({
      blocks: [ALPHA],
      translate: controlled.translate,
    });
    const failed: SegmentOutcome = { id: "0", status: "failed", code: "RESPONSE_MISSING_SEGMENT" };
    await service.toggle.execute();
    const sent = controlled.nextCall();
    near("alpha", 0);
    await sent;

    controlled.calls[0]?.options.onOutcome?.(streamedFrench("0", "shifted"));
    controlled.calls[0]?.options.onOutcome?.(failed);
    controlled.calls[0]?.finish(Result.ok([failed]));
    await service.status.whenIdle();

    expect(committed("alpha")).toBeUndefined();
    expect(controlled.calls).toHaveLength(1);
  });

  test("streamed_translation_of_a_request_that_fails_is_taken_back_and_sent_again", async () => {
    const controlled = controlledTranslator();
    const { service, near, committed } = setup({
      blocks: [ALPHA],
      translate: controlled.translate,
    });
    await service.toggle.execute();
    const sent = controlled.nextCall();
    near("alpha", 0);
    await sent;
    controlled.calls[0]?.options.onOutcome?.(streamedFrench("0", "shifted"));
    controlled.calls[0]?.finish(Result.fail(forbidden));
    await service.status.whenIdle();
    const afterFailure = committed("alpha");
    const resent = controlled.nextCall();
    await service.toggle.execute();
    await resent;

    expect(afterFailure).toBeUndefined();
    expect(sentBlocks(controlled.calls)[1]).toEqual(["Forks share code with upstream."]);
  });

  test("cancelled_request_does_not_set_error_state_and_leaves_no_unconfirmed_translation", async () => {
    const control = controlledTranslator();
    const { service, near, committed } = setup({
      blocks: [ALPHA, BETA],
      translate: control.translate,
    });
    await service.toggle.execute();
    const arrived = control.nextCall();
    near("alpha", 0);
    near("beta", 0);
    await arrived;
    const [call] = control.calls;

    call?.options.onOutcome?.(streamedFrench("0", "Forks share code with upstream."));
    await service.toggle.execute();
    call?.options.onOutcome?.(streamedFrench("1", "A fork keeps its own history."));
    call?.finish(Result.fail(requestCancelled()));
    await service.status.whenIdle();

    expect(service.status.state()).toEqual({ kind: "original" });
    expect(committed("alpha")).toBeUndefined();
    expect(committed("beta")).toBeUndefined();
  });

  test("cancelled_request_without_a_toggle_requeues_its_blocks_instead_of_failing", async () => {
    const { service, near, translator, committed } = setup({ blocks: [ALPHA] });
    translator.translate.mockImplementationOnce(async () => Result.fail(requestCancelled()));

    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();

    expect(translator.translate).toHaveBeenCalledTimes(2);
    expect(committed("alpha")).toBeDefined();
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("worker_that_disconnects_on_every_request_ends_in_unreachable_error_after_one_retry", async () => {
    const { service, near, translator, committed } = setup({ blocks: [ALPHA] });
    translator.translate.mockImplementation(async () => Result.fail(requestCancelled()));

    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();

    expect(translator.translate).toHaveBeenCalledTimes(2);
    expect(committed("alpha")).toBeUndefined();
    expect(service.status.state()).toMatchObject({
      kind: "error",
      error: { code: "PROVIDER_UNREACHABLE" },
    });
  });

  test("one_disconnect_cancelling_two_pipelined_requests_is_retried_once", async () => {
    const control = controlledTranslator();
    const fresh = translatedWith((markup) => `fr ${markup}`);
    const { service, near, committed } = setup({
      blocks: [ALPHA, BETA, GAMMA],
      translate: (request, options) =>
        control.calls.length < 2 ? control.translate(request, options) : fresh(request),
      maxSegmentsPerRequest: 2,
      firstRequestSegments: 2,
    });
    await service.toggle.execute();
    const arrived = control.nextCall();

    for (const id of ["alpha", "beta", "gamma"]) near(id, 0);

    await arrived;
    const [first] = control.calls;
    first?.options.onOutcome?.(streamedFrench("0", "Forks share code with upstream."));
    await flush();
    const pipelined = control.calls.length;
    first?.finish(Result.fail(requestCancelled()));
    control.calls[1]?.finish(Result.fail(requestCancelled()));
    await service.status.whenIdle();

    expect(pipelined).toBe(2);
    expect(service.status.state()).toEqual({ kind: "translated" });
    expect(committed("alpha")).toBeDefined();
    expect(committed("beta")).toBeDefined();
    expect(committed("gamma")).toBeDefined();
  });

  test("toggle_to_original_aborts_the_in_flight_request", async () => {
    const control = controlledTranslator();
    const { service, near } = setup({ blocks: [ALPHA], translate: control.translate });
    await service.toggle.execute();
    const arrived = control.nextCall();
    near("alpha", 0);
    await arrived;
    const signal = control.calls[0]?.options.signal;
    const abortedBefore = signal?.aborted;

    await service.toggle.execute();

    expect(abortedBefore).toBe(false);
    expect(signal?.aborted).toBe(true);
  });

  test("pipeline_keeps_one_request_ahead_while_streaming", async () => {
    const control = controlledTranslator();
    const { service, near } = setup({
      blocks: [ALPHA, BETA, GAMMA, DELTA],
      translate: control.translate,
      maxSegmentsPerRequest: 1,
      firstRequestSegments: 1,
    });
    await service.toggle.execute();

    for (const id of ["alpha", "beta", "gamma", "delta"]) near(id, 0);

    await flush();
    const [first] = control.calls;
    first?.options.onOutcome?.(streamedFrench("0", "A fork keeps its own history."));
    await flush();
    const whileStreaming = sentBlocks(control.calls);
    first?.finish(Result.ok([streamedFrench("0", "A fork keeps its own history.")]));
    await flush();

    expect(whileStreaming).toEqual([
      ["A fork keeps its own history."],
      ["Forks share code with upstream."],
    ]);
    expect(sentBlocks(control.calls)).toEqual([
      ["A fork keeps its own history."],
      ["Forks share code with upstream."],
      ["Pull requests flow back upstream."],
    ]);
  });

  test("rank_zero_requests_follow_document_order", async () => {
    const { service, near, sentMarkup } = setup({ blocks: [ALPHA, BETA, GAMMA, DELTA] });

    await service.toggle.execute();
    near("delta", 0);
    near("gamma", 0);
    near("alpha", 0);
    near("beta", 0);
    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([
      [
        "Forks share code with upstream.",
        "A fork keeps its own history.",
        "Pull requests flow back upstream.",
        "Deleting a fork is permanent.",
      ],
    ]);
  });

  test("rank_zero_is_split_into_balanced_requests_across_slots", async () => {
    const { service, near, sentMarkup } = setup({
      blocks: [DELTA, LONG, BETA, GAMMA, ALPHA],
      firstRequestSegments: 1,
      concurrency: () => Option.some(2),
    });

    await service.toggle.execute();

    for (const id of ["delta", "long", "beta", "gamma", "alpha"]) near(id, 0);

    await service.status.whenIdle();

    expect(sentMarkup()).toEqual([
      ["Deleting a fork is permanent."],
      [LONG_SENTENCE],
      [
        "A fork keeps its own history.",
        "Pull requests flow back upstream.",
        "Forks share code with upstream.",
      ],
    ]);
  });

  test("visible_content_goes_out_in_parallel_requests_before_any_concurrency_is_learned", async () => {
    const control = controlledTranslator();
    const { service, near } = setup({
      blocks: [ALPHA, BETA, GAMMA, DELTA, LONG],
      translate: control.translate,
      firstRequestSegments: 1,
      concurrency: () => Option.none(),
      maxConcurrency: 4,
    });
    await service.toggle.execute();

    for (const id of ["alpha", "beta", "gamma", "delta", "long"]) near(id, 0);

    await flush();

    expect(sentBlocks(control.calls)).toEqual([
      ["A fork keeps its own history."],
      ["Forks share code with upstream."],
      ["Pull requests flow back upstream."],
      ["Deleting a fork is permanent."],
      [LONG_SENTENCE],
    ]);
  });

  test("first_request_takes_the_shortest_visible_text_blocks_while_other_lanes_open", async () => {
    const control = controlledTranslator();
    const { service, near } = setup({
      blocks: [LONG, GAMMA, ALPHA, paragraph("note", "[1]"), BETA],
      translate: control.translate,
      firstRequestSegments: 2,
      concurrency: () => Option.none(),
    });
    await service.toggle.execute();

    for (const id of ["long", "gamma", "alpha", "note", "beta"]) near(id, 0);

    await flush();
    const [first, ...others] = sentBlocks(control.calls);

    expect(first).toEqual(["Forks share code with upstream.", "A fork keeps its own history."]);
    expect(others.flat().sort()).toEqual(
      [LONG_SENTENCE, "Pull requests flow back upstream."].sort(),
    );
    expect(others.length).toBeGreaterThan(1);
  });

  test("one_failed_request_among_thirty_blocks_leaves_none_untranslated", async () => {
    const blocks = Array.from({ length: 30 }, (_, index) =>
      paragraph(`p${index}`, `Sentence number ${index} has enough words.`),
    );
    const { service, surface, near, translator } = setup({ blocks });
    translator.translate
      .mockImplementationOnce(french)
      .mockImplementationOnce(async () => Result.fail(broken));

    await service.toggle.execute();
    for (const { id } of blocks) near(id.value, 0);
    await service.status.whenIdle();

    expect(surface.translations.size).toBe(30);
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("batch_that_always_fails_is_left_original_and_counted_until_the_next_toggle", async () => {
    const { service, near, sentMarkup, committed, translator } = setup({
      blocks: [ALPHA, BETA, GAMMA],
      maxSegmentsPerRequest: 1,
      firstRequestSegments: 1,
      translate: async (request) =>
        request.segments.some(({ markup }) => markup.startsWith("Forks"))
          ? Result.fail(broken)
          : french(request),
    });
    const attempts = (): number =>
      sentMarkup().filter(([markup]) => markup?.startsWith("Forks")).length;

    await service.toggle.execute();
    for (const id of ["alpha", "beta", "gamma"]) near(id, 0);
    await service.status.whenIdle();
    near("alpha", 0);
    await service.status.whenIdle();
    const leftOut = { state: service.status.state(), attempts: attempts() };
    translator.translate.mockImplementation(french);
    await service.toggle.execute();
    await service.toggle.execute();
    await service.status.whenIdle();

    expect(leftOut).toEqual({ state: { kind: "translated", untranslated: 1 }, attempts: 3 });
    expect(committed("beta")).toBeDefined();
    expect(committed("gamma")).toBeDefined();
    expect(committed("alpha")).toBeDefined();
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("progress_counts_the_blocks_translated_among_those_within_reach", async () => {
    const { service, near } = setup({
      blocks: [ALPHA, BETA, GAMMA, DELTA],
      maxSegmentsPerRequest: 1,
      firstRequestSegments: 1,
    });
    const seen: unknown[] = [];
    service.status.subscribe((state) => {
      if (state.kind === "translating" && state.progress) seen.push(state.progress);
    });

    await service.toggle.execute();
    for (const id of ["alpha", "beta", "gamma"]) near(id, 0);
    await service.status.whenIdle();

    expect(seen).toEqual([
      { done: 1, total: 3 },
      { done: 2, total: 3 },
      { done: 3, total: 3 },
    ]);
  });

  test("a_block_whose_reply_is_refused_is_counted_and_sent_again_on_retry", async () => {
    const { service, near, translator, committed } = setup({
      blocks: [ALPHA, BETA],
      translate: refusingForks,
    });

    await service.toggle.execute();
    for (const id of ["alpha", "beta"]) near(id, 0);
    await service.status.whenIdle();
    const before = service.status.state();
    translator.translate.mockImplementation(french);
    await service.retry.execute();
    await service.status.whenIdle();

    expect(before).toEqual({ kind: "translated", untranslated: 1 });
    expect(service.status.state()).toEqual({ kind: "translated" });
    expect(committed("beta")).toBeDefined();
  });

  test("a_refused_block_removed_from_the_page_is_no_longer_counted", async () => {
    const { service, near, detach } = setup({
      blocks: [ALPHA, BETA],
      translate: refusingForks,
    });

    await service.toggle.execute();
    for (const id of ["alpha", "beta"]) near(id, 0);
    await service.status.whenIdle();
    const before = service.status.state();
    detach("alpha");
    await service.status.whenIdle();

    expect(before).toEqual({ kind: "translated", untranslated: 1 });
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("a_refused_block_redrawn_under_another_id_is_counted_once", async () => {
    const { service, near, detach, discover } = setup({
      blocks: [ALPHA, BETA],
      translate: refusingForks,
    });

    await service.toggle.execute();
    for (const id of ["alpha", "beta"]) near(id, 0);
    await service.status.whenIdle();
    detach("alpha");
    discover({ ...ALPHA, id: blockId("alpha-redrawn") });
    near("alpha-redrawn", 0);
    await service.status.whenIdle();

    expect(service.status.state()).toEqual({ kind: "translated", untranslated: 1 });
  });

  test("a_block_set_aside_then_removed_is_no_longer_counted", async () => {
    const { service, near, detach } = setup({
      blocks: [ALPHA, BETA],
      maxSegmentsPerRequest: 1,
      firstRequestSegments: 1,
      translate: async (request) =>
        request.segments.some(({ markup }) => markup.startsWith("Forks"))
          ? Result.fail(broken)
          : french(request),
    });

    await service.toggle.execute();
    for (const id of ["alpha", "beta"]) near(id, 0);
    await service.status.whenIdle();
    const before = service.status.state();
    detach("alpha");
    await service.status.whenIdle();

    expect(before).toEqual({ kind: "translated", untranslated: 1 });
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("a_page_reached_without_reloading_forgets_the_refused_blocks_of_the_previous_one", async () => {
    const { service, surface, near, detach, discover } = setup({
      blocks: [ALPHA],
      translate: refusingForks,
    });

    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();
    surface.brief = { ...brief, url: "https://github.com/next", title: "Next page" };
    detach("alpha");
    discover(BETA);
    near("beta", 0);
    await service.status.whenIdle();

    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("a_block_removed_while_its_request_runs_is_not_counted_as_done", async () => {
    const controlled = controlledTranslator();
    const { service, near, detach } = setup({
      blocks: [ALPHA, BETA],
      translate: controlled.translate,
    });
    const seen: unknown[] = [];
    service.status.subscribe((state) => {
      if (state.kind === "translating" && state.progress) seen.push(state.progress);
    });
    await service.toggle.execute();
    const sent = controlled.nextCall();
    for (const id of ["alpha", "beta"]) near(id, 0);
    await sent;

    detach("alpha");
    controlled.calls[0]?.finish(
      Result.ok([
        streamedFrench("0", "Forks share code with upstream."),
        streamedFrench("1", "A fork keeps its own history."),
      ]),
    );
    await service.status.whenIdle();

    expect(seen).toEqual([{ done: 1, total: 1 }]);
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("retry_sends_only_the_blocks_left_in_the_original", async () => {
    const { service, near, translator, requests } = setup({
      blocks: [ALPHA, BETA],
      maxSegmentsPerRequest: 1,
      firstRequestSegments: 1,
      translate: async (request) =>
        request.segments.some(({ markup }) => markup.startsWith("Forks"))
          ? Result.fail(broken)
          : french(request),
    });

    await service.toggle.execute();
    for (const id of ["alpha", "beta"]) near(id, 0);
    await service.status.whenIdle();
    const before = { state: service.status.state(), calls: requests().length };
    translator.translate.mockImplementation(french);
    await service.retry.execute();
    await service.status.whenIdle();

    expect(before.state).toEqual({ kind: "translated", untranslated: 1 });
    expect(requests().length - before.calls).toBe(1);
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("outage_of_three_seconds_ends_with_every_block_translated", async () => {
    const clock = virtualClock();
    const blocks = Array.from({ length: 30 }, (_, index) =>
      paragraph(`p${index}`, `Sentence number ${index} has enough words.`),
    );
    const { service, surface, near } = setup({
      blocks,
      pause: clock.pause,
      translate: async (request) => (clock.now() < 3000 ? Result.fail(broken) : french(request)),
    });

    await service.toggle.execute();
    for (const { id } of blocks) near(id.value, 0);
    await clock.runUntil(service.status.whenIdle());

    expect(surface.translations.size).toBe(30);
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("bad_block_does_not_take_its_seven_neighbours_along", async () => {
    const blocks = Array.from({ length: 24 }, (_, index) =>
      paragraph(`p${index}`, `Sentence number ${index} has enough words.`),
    );
    const { service, surface, near, requests } = setup({
      blocks,
      translate: async (request) =>
        request.segments.some(({ markup }) => markup.startsWith("Sentence number 3 "))
          ? Result.fail(broken)
          : french(request),
    });

    await service.toggle.execute();
    for (const { id } of blocks) near(id.value, 0);
    await service.status.whenIdle();
    near("p3", 0);
    await service.status.whenIdle();

    expect(surface.translations.size).toBe(23);
    expect(requests()).toHaveLength(12);
    expect(service.status.state()).toEqual({ kind: "translated", untranslated: 1 });
  });

  test("left_out_block_far_from_the_screen_waits_until_it_comes_back", async () => {
    let scrollAway = (): void => undefined;
    const { service, near, far, translator, committed } = setup({
      blocks: [ALPHA],
      pause: async (ms) => {
        if (ms === 4000) scrollAway();
      },
    });
    scrollAway = () => far("alpha");
    translator.translate
      .mockImplementationOnce(async () => Result.fail(broken))
      .mockImplementationOnce(async () => Result.fail(broken));

    await service.toggle.execute();
    near("alpha", 0);
    await service.status.whenIdle();
    const whileFar = {
      state: service.status.state(),
      calls: translator.translate.mock.calls.length,
    };
    near("alpha", 0);
    await service.status.whenIdle();

    expect(whileFar).toEqual({ state: { kind: "translated", untranslated: 1 }, calls: 2 });
    expect(committed("alpha")).toBeDefined();
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("last_batch_of_the_page_gets_its_last_chance_after_four_seconds", async () => {
    const clock = virtualClock();
    const { service, surface, near, requests } = setup({
      blocks: [ALPHA, BETA, GAMMA],
      pause: clock.pause,
      translate: async (request) => (clock.now() < 3000 ? Result.fail(broken) : french(request)),
    });

    await service.toggle.execute();
    for (const id of ["alpha", "beta", "gamma"]) near(id, 0);
    await clock.runUntil(service.status.whenIdle());

    expect(surface.translations.size).toBe(3);
    expect(requests()).toHaveLength(5);
    expect(clock.now()).toBe(7000);
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("three_bad_blocks_in_a_row_do_not_stop_the_last_chances", async () => {
    const blocks = Array.from({ length: 8 }, (_, index) =>
      paragraph(`p${index}`, `Sentence number ${index} has enough words.`),
    );
    const { service, surface, near, requests } = setup({
      blocks,
      translate: async (request) =>
        request.segments.some(({ markup }) => /number [012] /.test(markup))
          ? Result.fail(broken)
          : french(request),
    });

    await service.toggle.execute();
    for (const { id } of blocks) near(id.value, 0);
    await service.status.whenIdle();

    expect(surface.translations.size).toBe(5);
    expect(requests()).toHaveLength(10);
    expect(service.status.state()).toEqual({ kind: "translated", untranslated: 3 });
  });

  test("unreachable_server_ends_the_last_chances_with_its_error", async () => {
    const unreachable = providerError("PROVIDER_UNREACHABLE", "Ollama is not reachable.");
    const { service, near, translator } = setup({
      blocks: [ALPHA, BETA, GAMMA, DELTA],
      translate: async () => Result.fail(unreachable),
    });
    translator.translate
      .mockImplementationOnce(async () => Result.fail(broken))
      .mockImplementationOnce(async () => Result.fail(broken));

    await service.toggle.execute();
    for (const id of ["alpha", "beta", "gamma", "delta"]) near(id, 0);
    await service.status.whenIdle();

    expect(service.status.state()).toEqual({ kind: "error", error: unreachable });
    expect(translator.translate.mock.calls.length).toBeLessThanOrEqual(4);
  });

  test("toggle_during_the_wait_before_the_last_chances_cancels_it", async () => {
    const waits: AbortSignal[] = [];
    const { service, near, translator } = setup({
      blocks: [ALPHA],
      translate: async () => Result.fail(broken),
      pause: async (ms, signal) => {
        if (ms !== 4000) return;

        waits.push(signal);
        await new Promise<void>((resolve) => {
          signal.addEventListener("abort", () => resolve(), { once: true });
        });
      },
    });

    await service.toggle.execute();
    near("alpha", 0);
    await flush();
    await service.toggle.execute();
    await service.status.whenIdle();

    expect(waits.map((signal) => signal.aborted)).toEqual([true]);
    expect(translator.translate).toHaveBeenCalledTimes(2);
    expect(service.status.state()).toEqual({ kind: "original" });
  });
});

const sentTexts = (translator: {
  translate: { mock: { calls: [BatchRequest, ...unknown[]][] } };
}) =>
  translator.translate.mock.calls.flatMap(([request]) =>
    request.segments.map(({ markup }) => markup),
  );

describe("one passage alone", () => {
  const story = [paragraph("a", "Forks share code."), paragraph("b", "Branches live inside.")];

  test("a_passage_is_translated_alone_on_a_page_never_translated", async () => {
    const { service, surface, translator } = setup({ blocks: story });

    await service.open.execute();
    surface.listeners[0]?.onProximity(blockId("a"), Option.some(0));
    surface.listeners[0]?.onProximity(blockId("b"), Option.some(0));
    service.togglePassage.execute({ passageId: "b" });
    await service.status.whenIdle();

    expect(sentTexts(translator)).toEqual(["Branches live inside."]);
    expect([...surface.translations.keys()]).toEqual(["b"]);
    expect(service.status.state()).toEqual({ kind: "original" });
  });

  test("a_passage_goes_back_to_the_original_then_to_its_translation_without_a_request", async () => {
    const { service, surface, translator } = setup({ blocks: story });

    await service.open.execute();
    service.togglePassage.execute({ passageId: "a" });
    await service.status.whenIdle();
    service.togglePassage.execute({ passageId: "a" });
    const back = surface.passageViews.get("a");
    service.togglePassage.execute({ passageId: "a" });

    expect({ back, again: surface.passageViews.get("a") }).toEqual({
      back: "original",
      again: "translated",
    });
    expect(translator.translate).toHaveBeenCalledTimes(1);
  });

  test("on_a_translated_page_a_passage_shows_its_original_and_the_page_stays_translated", async () => {
    const { service, surface, near } = setup({ blocks: story });

    await service.toggle.execute();
    near("a", 0);
    near("b", 0);
    await service.status.whenIdle();
    service.togglePassage.execute({ passageId: "a" });

    expect([...surface.passageViews]).toEqual([["a", "original"]]);
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("the_page_is_translated_after_a_passage_without_sending_it_again", async () => {
    const { service, translator, near } = setup({ blocks: story });

    await service.open.execute();
    near("a", 0);
    near("b", 0);
    service.togglePassage.execute({ passageId: "a" });
    await service.status.whenIdle();
    await service.toggle.execute();
    await service.status.whenIdle();

    expect(sentTexts(translator)).toEqual(["Forks share code.", "Branches live inside."]);
    expect(service.status.state()).toEqual({ kind: "translated" });
  });

  test("a_passage_that_scrolls_away_is_still_translated", async () => {
    const reply = Promise.withResolvers<void>();
    const { service, surface, near, far } = setup({
      blocks: story,
      translate: async (request, options) => {
        await reply.promise;

        return options?.signal?.aborted
          ? Result.fail(requestCancelled())
          : french(request, options);
      },
    });

    await service.open.execute();
    near("a", 0);
    service.togglePassage.execute({ passageId: "a" });
    await Promise.resolve();
    await Promise.resolve();
    far("a");
    reply.resolve();
    await service.status.whenIdle();

    expect([...surface.translations.keys()]).toEqual(["a"]);
  });

  test("asking_again_while_a_passage_waits_gives_it_up", async () => {
    const pending: BlockId[][] = [];
    const { service, surface } = setup({
      blocks: story,
      translate: (_request, options) =>
        new Promise((resolve) => {
          options?.signal?.addEventListener("abort", () =>
            resolve(Result.fail(requestCancelled())),
          );
        }),
    });

    service.status.followPassages((ids) => pending.push(ids));
    await service.open.execute();
    service.togglePassage.execute({ passageId: "a" });
    await new Promise((resolve) => setTimeout(resolve));
    service.togglePassage.execute({ passageId: "a" });
    await service.status.whenIdle();

    expect(pending.map((ids) => ids.map(({ value }) => value))).toEqual([["a"], []]);
    expect(surface.translations.size).toBe(0);
  });

  test("a_failed_passage_is_reported_and_the_retry_asks_for_it_alone", async () => {
    let allowed = false;
    const { service, surface, translator, near } = setup({
      blocks: story,
      translate: async (request) => (allowed ? french(request) : Result.fail(forbidden)),
    });

    await service.open.execute();
    near("a", 0);
    near("b", 0);
    service.togglePassage.execute({ passageId: "b" });
    await service.status.whenIdle();
    const failed = service.status.state();
    near("a", 1);
    allowed = true;
    await service.retry.execute();
    await service.status.whenIdle();

    expect(failed).toEqual({ kind: "error", error: forbidden });
    expect(sentTexts(translator)).toEqual(["Branches live inside.", "Branches live inside."]);
    expect([...surface.translations.keys()]).toEqual(["b"]);
    expect(service.status.state()).toEqual({ kind: "original" });
  });

  test("a_passage_the_model_cannot_translate_is_a_failure_to_act_on", async () => {
    const { service } = setup({ blocks: story, translate: refusingForks });

    await service.open.execute();
    service.togglePassage.execute({ passageId: "a" });
    await service.status.whenIdle();

    expect(service.status.state()).toMatchObject({
      kind: "error",
      error: { code: "PROVIDER_BAD_RESPONSE" },
    });
  });

  test("a_passage_still_waited_for_is_asked_again_alone_when_outdated", async () => {
    let installed = false;
    const { service, surface, translator } = setup({
      blocks: story,
      translate: async (request) => (installed ? french(request) : Result.fail(forbidden)),
    });

    await service.open.execute();
    service.togglePassage.execute({ passageId: "a" });
    await service.status.whenIdle();
    installed = true;
    service.outdate.execute();
    await service.status.whenIdle();

    expect(sentTexts(translator)).toEqual(["Forks share code.", "Forks share code."]);
    expect([...surface.translations.keys()]).toEqual(["a"]);
    expect(service.status.state()).toEqual({ kind: "original" });
  });

  test("a_passage_leaving_the_page_while_it_is_outdated_is_no_longer_waited_for", async () => {
    const { service, surface, detach } = setup({
      blocks: [paragraph("alpha", "Forks share code with upstream.")],
      translate: () => new Promise(() => undefined),
    });
    const waited: string[][] = [];

    service.status.followPassages((ids) => waited.push(ids.map(({ value }) => value)));
    await service.open.execute();
    service.togglePassage.execute({ passageId: "alpha" });

    spyOn(surface, "show").mockImplementation(() => detach("alpha"));
    service.outdate.execute();

    expect(waited.at(-1)).toEqual([]);
  });

  test("a_new_target_language_translates_the_passage_again", async () => {
    const { service, translator } = setup({ blocks: story });

    await service.open.execute();
    service.togglePassage.execute({ passageId: "a" });
    await service.status.whenIdle();
    service.changeTarget.execute({ target: "de" });
    service.togglePassage.execute({ passageId: "a" });
    await service.status.whenIdle();

    expect(translator.translate.mock.calls.map(([request]) => request.target.value)).toEqual([
      "fr",
      "de",
    ]);
  });
});
