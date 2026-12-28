import { describe, expect, test } from "bun:test";
import { defaultSettings, type Settings } from "@lambe/settings/domain/settings";
import { toRuntimeConfig } from "./runtime-config";
import { toWorkerConfig } from "./worker/worker-config";

const settingsWith = (change: (defaults: Settings) => Settings): Settings =>
  change(defaultSettings("fr-FR"));

const configOf = (settings: Settings) => ({
  ...toRuntimeConfig(settings),
  ...toWorkerConfig(settings),
});

const TERM = { term: "fork", translation: "fourche", target: "fr", site: "" };

describe("toRuntimeConfig", () => {
  test("user_settings_are_carried_over", () => {
    const config = configOf(
      settingsWith((defaults) => ({
        ...defaults,
        target: "pt-BR",
        provider: { ...defaults.provider, kind: "openai-compatible", timeoutMs: 5000 },
        prompt: "Keep it formal.",
        glossary: [TERM],
        debug: true,
      })),
    );

    expect(config.target.value).toBe("pt-BR");
    expect(config.provider.kind).toBe("openai-compatible");
    expect(config.provider.timeoutMs).toBe(5000);
    expect(config.guidelines.unwrapOr("")).toBe("Keep it formal.");
    expect(config.glossary).toEqual([TERM]);
    expect(config.debug).toBe(true);
  });

  test("blank_prompt_keeps_the_default_guidelines", () => {
    const config = configOf(settingsWith((defaults) => ({ ...defaults, prompt: "  \n" })));

    expect(config.guidelines.isNone()).toBe(true);
  });

  test("contexts_tokens_follow_the_model_family", () => {
    const config = configOf(
      settingsWith((defaults) => ({
        ...defaults,
        provider: { ...defaults.provider, model: "qwen3:8b" },
      })),
    );

    expect(config.contextTokens).toBe(8192);
  });
});
