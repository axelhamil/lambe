import { describe, expect, test } from "bun:test";
import { inMemorySettings } from "../testing/in-memory-settings";
import { ChangeSettingsUseCase } from "./change-settings.use-case";

describe("ChangeSettingsUseCase", () => {
  test("withdrawing_consent_clears_consent_at", async () => {
    const { store, current } = inMemorySettings({ consentAt: 1_760_000_000_000 });

    await new ChangeSettingsUseCase(store).execute({ kind: "consent-withdrawn" });

    expect(current().consentAt).toBeUndefined();
  });
});
