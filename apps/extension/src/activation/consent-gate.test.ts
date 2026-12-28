import { describe, expect, test } from "bun:test";
import { defaultSettings } from "@lambe/settings/domain/settings";
import { SETTINGS_KEY, SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { fakeStorageArea } from "@lambe/settings/infrastructure/testing/fake-storage-area";
import { runWithConsent } from "./consent-gate";

const storeWith = (consentAt: number | undefined): SettingsStore =>
  new SettingsStore(
    fakeStorageArea({ [SETTINGS_KEY]: { ...defaultSettings("en"), consentAt } }).area,
    "en",
  );

const run = async (consentAt: number | undefined) => {
  const done: string[] = [];

  await runWithConsent(
    storeWith(consentAt),
    () => done.push("translated"),
    () => done.push("settings opened"),
  );

  return done;
};

describe("runWithConsent", () => {
  test("dot_click_before_consent_opens_the_settings_instead_of_translating", async () => {
    expect(await run(undefined)).toEqual(["settings opened"]);
  });

  test("dot_click_after_consent_translates", async () => {
    expect(await run(1)).toEqual(["translated"]);
  });
});
