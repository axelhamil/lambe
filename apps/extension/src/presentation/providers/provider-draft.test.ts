import { expect, test } from "bun:test";
import { defaultSettings } from "@lambe/settings/domain/settings";
import { draftOf, switchKind } from "./provider-draft";

test("switching_kind_resets_the_model_and_default_base_url", () => {
  const ollama = draftOf(defaultSettings("en").provider);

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
