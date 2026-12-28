import { describe, expect, test } from "bun:test";
import { inMemorySettings } from "../testing/in-memory-settings";
import { SaveGuidelinesUseCase } from "./save-guidelines.use-case";

const DEFAULT_TEXT = "Translate faithfully.";

describe("SaveGuidelinesUseCase", () => {
  test("identical_to_default_is_stored_as_empty", async () => {
    const { store, current } = inMemorySettings({ prompt: "Keep it short." });

    await new SaveGuidelinesUseCase(store, DEFAULT_TEXT).execute(`  ${DEFAULT_TEXT}\n`);

    expect(current().prompt).toBe("");
  });
});
