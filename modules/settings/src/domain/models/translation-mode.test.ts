import { describe, expect, test } from "bun:test";
import { defaultSettings } from "../settings";
import { modeOf } from "./translation-mode";

const { provider } = defaultSettings("en");

describe("translation mode", () => {
  test("quality_is_the_mode_of_a_new_install", () => {
    expect(modeOf(provider).toUndefined()).toBe("quality");
  });

  test("another_model_or_another_kind_of_server_has_no_mode", () => {
    expect(modeOf({ ...provider, model: "translategemma:4b" }).toUndefined()).toBe("fast");
    expect(modeOf({ ...provider, model: "gemma3:12b" }).isNone()).toBe(true);
    expect(modeOf({ ...provider, kind: "openai-compatible" }).isNone()).toBe(true);
  });
});
