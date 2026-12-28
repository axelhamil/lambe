import { describe, expect, test } from "bun:test";
import { fakeHostAccess } from "@lambe/access/application/testing/fake-host-access";
import { Option } from "@lambe/kernel/option";
import { fakeOllama } from "@lambe/providers/infrastructure/testing/fake-ollama";
import { defaultSettings } from "@lambe/settings/domain/settings";
import { SecretsStore } from "@lambe/settings/infrastructure/chrome/secrets-store";
import { SETTINGS_KEY, SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { fakeStorageArea } from "@lambe/settings/infrastructure/testing/fake-storage-area";
import { renderError } from "../../i18n/render-error";
import {
  editBaseUrl,
  type ProviderDraft,
  providerDraft,
  providerModel,
  switchKind,
} from "./provider-model";

const EXTENSION_ID = "lambeextensionid";

type Route = (url: string, init?: RequestInit) => Response | Promise<Response>;

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const ollamaTags = (...names: string[]): Route => {
  return () => json({ models: names.map((name) => ({ name })) });
};

const unreachable: Route = () => {
  throw new TypeError("Failed to fetch");
};

function setup(route: Route = ollamaTags(), grants = true) {
  const storage = fakeStorageArea({ [SETTINGS_KEY]: defaultSettings("en") });
  const store = new SettingsStore(storage.area, "en");
  const { access: hostAccess } = fakeHostAccess({ grants });
  const model = providerModel({
    extensionId: EXTENSION_ID,
    fetch: async (input, init) => route(String(input), init),
    hostAccess,
    secrets: new SecretsStore(storage.area),
    update: (change) => store.update(change),
  });

  const requested = (): string[][] => hostAccess.request.mock.calls.map(([origins]) => origins);

  return { model, store, storage, requested };
}

const ollamaDraft = (model: string): ProviderDraft => ({
  kind: "ollama",
  baseUrl: "http://localhost:11434",
  model,
  apiKey: "",
});

const cloudDraft: ProviderDraft = {
  kind: "openai-compatible",
  baseUrl: "https://api.example.com/v1",
  model: "gpt-mini",
  apiKey: "sk-secret",
};

describe("provider model", () => {
  test("test_connection_lists_models_and_flags_a_missing_one", async () => {
    const { model } = setup(ollamaTags("gemma3:latest", "translategemma:12b"));

    const missing = await model.testConnection(ollamaDraft("qwen3:8b"));
    const implicitLatest = await model.testConnection(ollamaDraft("gemma3"));

    expect(missing).toEqual({
      kind: "ok",
      models: ["gemma3:latest", "translategemma:12b"],
      modelInstalled: false,
    });
    expect(implicitLatest).toMatchObject({ kind: "ok", modelInstalled: true });
  });

  test("forbidden_origin_returns_fixes_for_the_three_systems_with_the_runtime_id", async () => {
    const { model } = setup(() => new Response("", { status: 403 }));

    const view = await model.testConnection(ollamaDraft("gemma3"));

    if (view.kind !== "error") throw new Error(`expected an error, got ${view.kind}`);

    const copyable = view.fix.map(({ os, steps }) => ({
      os,
      texts: steps.flatMap((step) =>
        step.kind === "command" ? [step.text] : step.line.map((line) => [line]).unwrapOr([]),
      ),
    }));

    expect(view.error.code).toBe("PROVIDER_FORBIDDEN_ORIGIN");
    expect(copyable.map(({ os }) => os)).toEqual(["linux", "macos", "windows"]);
    expect(
      copyable.every(({ texts }) =>
        texts.some((text) => text.includes(`chrome-extension://${EXTENSION_ID}`)),
      ),
    ).toBe(true);
    expect(copyable[0]?.texts).toContain(
      `Environment="OLLAMA_ORIGINS=chrome-extension://${EXTENSION_ID}"`,
    );
  });

  test("only_a_local_ollama_model_is_asked_for_two_replies_at_once", async () => {
    const asked: string[] = [];
    const { model } = setup((url) => {
      asked.push(url);

      return json({ error: "busy" }, 500);
    });
    const { signal } = new AbortController();

    await model.answersOneByOne(cloudDraft, signal);
    await model.answersOneByOne(ollamaDraft("gpt-oss:120b-cloud"), signal);
    const askedElsewhere = asked.length;
    await model.answersOneByOne(ollamaDraft("gemma3"), signal);

    expect(askedElsewhere).toBe(0);
    expect(asked.filter((url) => url.endsWith("/api/chat"))).toHaveLength(2);
  });

  test.each([
    ["it_loaded_itself", false, ["gemma3 0s"]],
    ["that_was_already_there", true, []],
  ])("the_replies_check_unloads_only_a_model_%s", async (_case, loadedBefore, unloaded) => {
    const ollama = fakeOllama(Date.now);
    const { model } = setup(ollama.fetch);

    if (loadedBefore)
      ollama.running.set("gemma3", { contextTokens: 8192, expiresAt: Date.now() + 60_000 });

    await model.answersOneByOne(ollamaDraft("gemma3"), new AbortController().signal);

    expect(ollama.deadlines).toEqual(unloaded);
  });

  test("unreachable_error_carries_the_base_url", async () => {
    const { model } = setup(unreachable);

    const view = await model.testConnection(ollamaDraft("gemma3"));

    expect(view).toMatchObject({
      kind: "error",
      error: { code: "PROVIDER_UNREACHABLE", params: { baseUrl: "http://localhost:11434" } },
      fix: [],
    });
  });

  test("unauthorized_error_hints_the_api_key", async () => {
    const { model } = setup(() => json({ error: "bad key" }, 401));

    const view = await model.testConnection(cloudDraft);

    if (view.kind !== "error") throw new Error(`expected an error, got ${view.kind}`);

    expect(view.error.code).toBe("PROVIDER_UNAUTHORIZED");
    expect(renderError(view.error)).toContain("API key");
    expect(JSON.stringify(view)).not.toContain(cloudDraft.apiKey);
  });

  test("saving_a_non_local_base_url_requests_its_origin_first", async () => {
    const { model, store, requested } = setup();

    const saved = await model.save(cloudDraft);
    const { provider } = (await store.load()).settings;

    expect(saved.isSuccess).toBe(true);
    expect(requested()).toEqual([["https://api.example.com/*"]]);
    expect(provider).toMatchObject({
      kind: "openai-compatible",
      baseUrl: "https://api.example.com/v1",
      model: "gpt-mini",
    });
  });

  test("denied_origin_prompt_keeps_the_old_provider", async () => {
    const { model, store, storage } = setup(ollamaTags(), false);

    const saved = await model.save(cloudDraft);

    expect(saved.isFailure).toBe(true);
    expect(saved.isFailure && saved.getError()).toEqual({
      code: "ORIGIN_DENIED",
      origin: "https://api.example.com/*",
    });
    expect((await store.load()).settings.provider).toEqual(defaultSettings("en").provider);
    expect(storage.stored("lambe:secrets")).toBeUndefined();
  });

  test("api_key_is_saved_to_secrets_not_to_settings", async () => {
    const { model, storage } = setup();

    await model.save(cloudDraft);

    expect(await new SecretsStore(storage.area).apiKeyFor(cloudDraft.baseUrl)).toEqual(
      Option.some("sk-secret"),
    );
    expect(JSON.stringify(storage.stored(SETTINGS_KEY))).not.toContain("sk-secret");
  });

  test("only_an_address_already_allowed_is_asked_for_its_models_without_a_test", async () => {
    const local = setup(ollamaTags("translategemma:4b"));
    const remote = setup(ollamaTags("translategemma:4b"));
    const elsewhere = { ...ollamaDraft("translategemma:4b"), baseUrl: "http://192.168.1.20:11434" };

    const known = await local.model.lookUp(ollamaDraft("translategemma:12b"));
    const refused = await remote.model.lookUp(elsewhere);

    expect(known.toUndefined()).toMatchObject({ kind: "ok", models: ["translategemma:4b"] });
    expect(refused.isNone()).toBe(true);
    expect(remote.requested()).toEqual([]);
  });

  test("switching_kind_resets_the_model_and_default_base_url", () => {
    const ollama = providerDraft(defaultSettings("en").provider, Option.none());

    const cloud = switchKind({ ...ollama, model: "gemma3" }, "openai-compatible");
    const back = switchKind(cloud, "ollama");

    expect(cloud).toEqual({
      kind: "openai-compatible",
      baseUrl: "http://localhost:1234/v1",
      model: "",
      apiKey: "",
    });
    expect(back).toEqual(ollama);
  });

  test("editing_the_base_url_to_another_origin_never_sends_the_stored_key", async () => {
    const sent: string[] = [];
    const { model } = setup((url, init) => {
      sent.push(`${url} ${new Headers(init?.headers).get("authorization")}`);

      return json({ data: [] });
    });
    const saved = { ...defaultSettings("en").provider, ...cloudDraft };

    const sameOrigin = editBaseUrl(cloudDraft, "https://api.example.com/v2", saved);
    const elsewhere = editBaseUrl(cloudDraft, "https://other.example.net/v1", saved);
    await model.testConnection(elsewhere);

    expect(sameOrigin.apiKey).toBe("sk-secret");
    expect(elsewhere.apiKey).toBe("");
    expect(sent.join("\n")).not.toContain("sk-secret");
  });
});
