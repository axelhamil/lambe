import { describe, expect, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import { ModelKeeper } from "@lambe/providers/application/services/model-keeper";
import { memoryOf } from "@lambe/providers/infrastructure/provider-factory";
import { fakeOllama } from "@lambe/providers/infrastructure/testing/fake-ollama";
import {
  defaultSettings,
  type ProviderSettings,
  type Settings,
} from "@lambe/settings/domain/settings";
import { SecretsStore } from "@lambe/settings/infrastructure/chrome/secrets-store";
import { SETTINGS_KEY, SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { fakeStorageArea } from "@lambe/settings/infrastructure/testing/fake-storage-area";
import { fakeRuntimePort } from "@lambe/translation/application/testing/fake-runtime-port";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { WorkerHost } from "../application/worker/sessions/worker-host";
import { AnswerBatchUseCase } from "../application/worker/use-cases/answer-batch.use-case";
import { WarmUpModelUseCase } from "../application/worker/use-cases/warm-up-model.use-case";
import { toWorkerConfig } from "../application/worker/worker-config";
import { type WorkerEnv, workerBuilder } from "./worker-builder";

const SECRETS_KEY = "lambe:secrets";

const LOCAL_ORIGIN = new URL(defaultSettings("en").provider.baseUrl).origin;

interface SentRequest {
  url: string;
  authorization: string | null;
  model: unknown;
}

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

const consented = (change: Partial<Settings> = {}): Settings => ({
  ...defaultSettings("en"),
  consentAt: 1,
  ...change,
});

const modelOf = (body: unknown): unknown => {
  if (typeof body !== "string") return undefined;

  const parsed: unknown = JSON.parse(body);

  return typeof parsed === "object" && parsed !== null && "model" in parsed
    ? parsed.model
    : undefined;
};

const keeperOver = (fetch: WorkerEnv["fetch"]): ModelKeeper =>
  new ModelKeeper({
    leases: { load: async () => [], save: async () => undefined },
    memoryOf: (target) => memoryOf(target, { ...ENV, fetch }),
    currentTarget: async () => defaultSettings("en").provider,
    pause: async () => undefined,
    now: ENV.now,
    log: ENV.log,
  });

const ENV = {
  cache: { getMany: async () => new Map(), setMany: async () => undefined },
  origin: "chrome-extension://test",
  now: () => 0,
  log: { debug: () => undefined },
};

const actionsOver = (host: WorkerHost) => {
  const answerBatch = new AnswerBatchUseCase(host, (_payload, translator) =>
    translator.translate(request),
  );
  const warmUpModel = new WarmUpModelUseCase(host);

  return {
    translate: () => answerBatch.execute(request),
    warmUp: () => warmUpModel.execute(),
  };
};

function hostOver(initial: Record<string, unknown>) {
  const storage = fakeStorageArea(initial);
  const sent: SentRequest[] = [];
  const fetch: WorkerEnv["fetch"] = async (input, init) => {
    sent.push({
      url: String(input),
      authorization: new Headers(init?.headers).get("authorization"),
      model: modelOf(init?.body),
    });

    return new Response("", { status: 500 });
  };
  const build = workerBuilder({ ...ENV, fetch, keeper: keeperOver(fetch) });
  const host = actionsOver(
    new WorkerHost({
      settings: new SettingsStore(storage.area, "en"),
      secrets: new SecretsStore(storage.area),
      build,
    }),
  );
  const translateOnce = async (): Promise<SentRequest | undefined> => {
    const before = sent.length;

    await host.translate();

    return sent.slice(before).find(({ model }) => model !== undefined);
  };

  return { storage, host, sent, translateOnce };
}

describe("WorkerHost", () => {
  test("translate_before_consent_never_calls_the_provider", async () => {
    const given = hostOver({ [SETTINGS_KEY]: defaultSettings("en") });

    const service = await given.host.translate();
    await given.host.warmUp();

    expect(service.isFailure).toBe(true);
    expect(service.isFailure && service.getError().code).toBe("CONSENT_REQUIRED");
    expect(given.sent).toEqual([]);
  });

  test("settings_change_rebuilds_the_provider_for_the_next_request", async () => {
    const given = hostOver({ [SETTINGS_KEY]: consented() });

    const first = await given.translateOnce();
    const next = consented();
    given.storage.changeFromElsewhere({
      [SETTINGS_KEY]: { newValue: { ...next, provider: { ...next.provider, model: "qwen3:8b" } } },
    });
    const second = await given.translateOnce();

    expect(first?.model).toBe("translategemma:12b");
    expect(second?.model).toBe("qwen3:8b");
  });

  test("openai_kind_builds_the_openai_adapter_with_the_stored_key", async () => {
    const settings = consented();
    const given = hostOver({
      [SETTINGS_KEY]: {
        ...settings,
        provider: {
          ...settings.provider,
          kind: "openai-compatible",
          baseUrl: "https://api.example.test/v1/",
          model: "gpt-test",
        },
      },
      [SECRETS_KEY]: { apiKey: "sk-stored", origin: "https://api.example.test" },
    });

    await given.host.warmUp();
    const beforeTranslating = given.sent.length;
    const sent = await given.translateOnce();

    expect(beforeTranslating).toBe(0);
    expect(sent?.url).toBe("https://api.example.test/v1/chat/completions");
    expect(sent?.authorization).toBe("Bearer sk-stored");
    expect(sent?.model).toBe("gpt-test");
  });

  test("api_key_change_rebuilds_the_provider", async () => {
    const settings = consented();
    const given = hostOver({
      [SETTINGS_KEY]: {
        ...settings,
        provider: { ...settings.provider, kind: "openai-compatible", model: "gpt-test" },
      },
      [SECRETS_KEY]: { apiKey: "sk-old", origin: LOCAL_ORIGIN },
    });

    const first = await given.translateOnce();
    given.storage.changeFromElsewhere({
      [SECRETS_KEY]: { newValue: { apiKey: "sk-new", origin: LOCAL_ORIGIN } },
    });
    const second = await given.translateOnce();

    expect(first?.authorization).toBe("Bearer sk-old");
    expect(second?.authorization).toBe("Bearer sk-new");
  });

  test("key_saved_for_one_origin_is_never_sent_to_another", async () => {
    const settings = consented();
    const remote: ProviderSettings = {
      ...settings.provider,
      kind: "openai-compatible",
      model: "gpt-test",
    };
    const given = hostOver({
      [SETTINGS_KEY]: {
        ...settings,
        provider: { ...remote, baseUrl: "https://a.example.test/v1" },
      },
      [SECRETS_KEY]: { apiKey: "sk-a", origin: "https://a.example.test" },
    });

    const first = await given.translateOnce();
    given.storage.changeFromElsewhere({
      [SETTINGS_KEY]: {
        newValue: { ...settings, provider: { ...remote, baseUrl: "https://b.example.test/v1" } },
      },
    });
    const second = await given.translateOnce();

    expect(first?.authorization).toBe("Bearer sk-a");
    expect(second?.url).toBe("https://b.example.test/v1/chat/completions");
    expect(second?.authorization).toBeNull();
  });

  test("concurrent_first_requests_load_storage_once_and_build_once", async () => {
    const storage = fakeStorageArea({ [SETTINGS_KEY]: consented() });
    const reads: string[][] = [];
    const area = {
      ...storage.area,
      get: (keys: string[]) => {
        reads.push(keys);

        return storage.area.get(keys);
      },
    };
    const builds: string[] = [];
    const fetch = async (): Promise<Response> => new Response("", { status: 500 });
    const build = workerBuilder({ ...ENV, fetch, keeper: keeperOver(fetch) });
    const host = actionsOver(
      new WorkerHost({
        settings: new SettingsStore(area, "en"),
        secrets: new SecretsStore(area),
        build: (config, apiKey) => {
          builds.push(config.provider.model);

          return build(config, apiKey);
        },
      }),
    );

    await Promise.all([host.translate(), host.translate()]);
    await host.translate();

    expect(reads).toHaveLength(2);
    expect(builds).toEqual(["translategemma:12b"]);
  });

  test("a_translated_page_that_closes_gives_ollama_a_short_deadline", async () => {
    const settings = consented();
    const ollama = fakeOllama(ENV.now);
    const keeper = keeperOver(ollama.fetch);
    const { service } = workerBuilder({ ...ENV, fetch: ollama.fetch, keeper })(
      toWorkerConfig(settings),
      Option.none(),
    );
    const tab = fakeRuntimePort();
    keeper.follow(tab.port);

    await service.translate(request);
    tab.disconnect();
    await keeper.whenIdle();

    expect(ollama.deadlines).toEqual(["translategemma:12b 60s", "translategemma:12b 60s"]);
    expect(ollama.state.loads).toBe(1);
  });

  test("a_cancelled_translation_does_not_stop_the_load_it_waits_for", async () => {
    const ollama = fakeOllama(ENV.now);
    const calls: { url: string; signal: AbortSignal | null | undefined }[] = [];
    let finishLoad = (): void => undefined;
    const loadGate = new Promise<void>((resolve) => {
      finishLoad = resolve;
    });
    const fetch: WorkerEnv["fetch"] = async (input, init) => {
      calls.push({ url: String(input), signal: init?.signal });

      if (String(input).endsWith("/api/chat")) await loadGate;

      return ollama.fetch(input, init);
    };
    const { service } = workerBuilder({ ...ENV, fetch, keeper: keeperOver(fetch) })(
      toWorkerConfig(consented()),
      Option.none(),
    );
    const click = new AbortController();

    const translated = service.translate(request, { signal: click.signal });
    await new Promise((resolve) => setTimeout(resolve, 10));
    click.abort();
    const aborted = calls.map(({ signal }) => signal?.aborted);
    finishLoad();
    await translated;

    expect(aborted).toEqual([false, false]);
    expect(calls.map(({ url }) => new URL(url).pathname)).toEqual(["/api/ps", "/api/chat"]);
    expect(ollama.deadlines).toEqual(["translategemma:12b 60s"]);
  });

  test.each([
    ["everything", (_isList: boolean) => false],
    ["the_load", (isList: boolean) => isList],
  ])("ollama_that_never_answers_%s_fails_after_a_single_delay", async (_case, answers) => {
    const timeoutMs = 400;
    const settings = consented();
    const provider = { ...settings.provider, timeoutMs };
    const ollama = fakeOllama(ENV.now);
    const fetch: WorkerEnv["fetch"] = (input, init) => {
      if (answers(String(input).endsWith("/api/ps"))) return ollama.fetch(input, init);

      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    };
    const { service } = workerBuilder({ ...ENV, fetch, keeper: keeperOver(fetch) })(
      toWorkerConfig({ ...settings, provider }),
      Option.none(),
    );
    const startedAt = performance.now();

    const translated = await service.translate(request);
    const elapsed = performance.now() - startedAt;

    expect(translated.isFailure && translated.getError().code).toBe("PROVIDER_TIMEOUT");
    expect(elapsed).toBeLessThan(timeoutMs * 1.5);
  });

  test("a_model_that_runs_in_the_cloud_is_never_loaded_early", async () => {
    const settings = consented();
    const given = hostOver({
      [SETTINGS_KEY]: { ...settings, provider: { ...settings.provider, model: "gemma4:cloud" } },
    });

    await given.host.warmUp();

    expect(given.sent).toEqual([]);
  });
});
