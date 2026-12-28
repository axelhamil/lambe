import { describe, expect, test } from "bun:test";
import { fakeHostAccess } from "@lambe/access/application/testing/fake-host-access";
import { DEFAULT_GUIDELINES, guidelinesTextOf } from "@lambe/batches/domain/prompt/guidelines";
import { PROMPT_VERSION } from "@lambe/batches/domain/prompt/prompt-version";
import { Option } from "@lambe/kernel/option";
import { type ServerDraft, withBaseUrl } from "@lambe/providers/domain/server";
import { fakeOllama } from "@lambe/providers/infrastructure/testing/fake-ollama";
import { defaultSettings } from "@lambe/settings/domain/settings";
import { SecretsStore } from "@lambe/settings/infrastructure/chrome/secrets-store";
import { SETTINGS_KEY, SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { fakeStorageArea } from "@lambe/settings/infrastructure/testing/fake-storage-area";
import { connectionViewOf } from "../../presentation/providers/connection-view";
import { renderError } from "../../presentation/shell/i18n/render-error";
import { optionsKit } from "./options-kit";

const ORIGIN = "chrome-extension://lambeextensionid";

const CUSTOM = "Keep it short and plain.";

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

  Object.assign(chrome, { storage: { local: storage.area } });

  const { actions, reads } = optionsKit({
    store,
    secrets: new SecretsStore(storage.area),
    hostAccess,
    fetch: async (input, init) => route(String(input), init),
    uiLanguage: "en",
  });

  const model = {
    testConnection: async (draft: ServerDraft) =>
      connectionViewOf(await actions.testConnection.execute(draft), ORIGIN),
    lookUp: async (draft: ServerDraft) =>
      (await actions.lookUpModels.execute(draft)).map((found) => connectionViewOf(found, ORIGIN)),
    answersOneByOne: (draft: ServerDraft, signal: AbortSignal) =>
      actions.checkReplyMode.execute(draft, signal),
    save: (draft: ServerDraft) => actions.saveProvider.execute(draft),
  };
  const requested = (): string[][] => hostAccess.request.mock.calls.map(([origins]) => origins);

  return { actions, reads, model, store, storage, requested };
}

function promptSetup() {
  const { actions, reads, store } = setup();

  const model = async () => {
    const { prompt } = (await store.load()).settings;

    return {
      text: () => guidelinesTextOf(prompt),
      isCustom: () => prompt !== "",
      save: (draft: string) => actions.saveGuidelines.execute(draft),
      reset: () => actions.changeSettings.execute({ kind: "prompt", prompt: "" }),
      version: async () => ({
        prompt: PROMPT_VERSION,
        guidelinesId: await reads.guidelinesIdOf(prompt),
      }),
    };
  };

  return { model };
}

const ollamaDraft = (model: string): ServerDraft => ({
  kind: "ollama",
  baseUrl: "http://localhost:11434",
  model,
  apiKey: "",
});

const cloudDraft: ServerDraft = {
  kind: "openai-compatible",
  baseUrl: "https://api.example.com/v1",
  model: "gpt-mini",
  apiKey: "sk-secret",
};

describe("provider settings", () => {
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

  test("editing_the_base_url_to_another_origin_never_sends_the_stored_key", async () => {
    const sent: string[] = [];
    const { model } = setup((url, init) => {
      sent.push(`${url} ${new Headers(init?.headers).get("authorization")}`);

      return json({ data: [] });
    });
    const sameOrigin = withBaseUrl(cloudDraft, "https://api.example.com/v2", cloudDraft.baseUrl);
    const elsewhere = withBaseUrl(cloudDraft, "https://other.example.net/v1", cloudDraft.baseUrl);
    await model.testConnection(elsewhere);

    expect(sameOrigin.apiKey).toBe("sk-secret");
    expect(elsewhere.apiKey).toBe("");
    expect(sent.join("\n")).not.toContain("sk-secret");
  });
});

describe("prompt settings", () => {
  test("shows_the_default_text_until_customized", async () => {
    const { model } = promptSetup();
    const initial = await model();

    expect(initial.text()).toBe(DEFAULT_GUIDELINES);
    expect(initial.isCustom()).toBe(false);

    await initial.save(CUSTOM);
    const customized = await model();

    expect(customized.text()).toBe(CUSTOM);
    expect(customized.isCustom()).toBe(true);
  });

  test("save_changes_the_guidelines_id", async () => {
    const { model } = promptSetup();
    const before = await (await model()).version();

    await (await model()).save(CUSTOM);
    const after = await (await model()).version();

    expect(before).toEqual({ prompt: PROMPT_VERSION, guidelinesId: "" });
    expect(after.prompt).toBe(PROMPT_VERSION);
    expect(after.guidelinesId).toMatch(/^[0-9a-f]{12}$/);
  });

  test("reset_restores_the_default_and_clears_the_id", async () => {
    const { model } = promptSetup();

    await (await model()).save(CUSTOM);
    await (await model()).reset();
    const restored = await model();

    expect(restored.text()).toBe(DEFAULT_GUIDELINES);
    expect(restored.isCustom()).toBe(false);
    expect((await restored.version()).guidelinesId).toBe("");
  });
});
