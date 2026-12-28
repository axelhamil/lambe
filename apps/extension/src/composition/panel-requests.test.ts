import { describe, expect, mock, test } from "bun:test";
import { Result } from "@lambe/kernel/result";
import { defaultSettings } from "@lambe/settings/domain/settings";
import { SETTINGS_KEY, SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { fakeStorageArea } from "@lambe/settings/infrastructure/testing/fake-storage-area";
import { panelRequests } from "./panel-requests";

const SITE = "https://news.example";

async function askedWith(granted: string[], consentAt: number | undefined) {
  const { area } = fakeStorageArea({ [SETTINGS_KEY]: { ...defaultSettings("en"), consentAt } });
  const settings = new SettingsStore(area, "en");
  const openOptions = mock(async () => {});

  await panelRequests({
    settings,
    access: { granted: async () => granted },
    catalogOf: () => ({ listModels: async () => Result.ok([]) }),
    openOptions,
  }).autoTranslate(SITE);

  return { sites: (await settings.load()).settings.sites, asked: openOptions.mock.calls.length };
}

describe("requests of the quick panel", () => {
  test("a_site_already_open_to_lambe_is_translated_from_now_on_without_the_settings", async () => {
    expect(await askedWith(["https://*/*"], 1)).toEqual({
      sites: [{ origin: SITE, autoTranslate: true, hideBubble: false }],
      asked: 0,
    });
  });

  test("a_site_that_still_needs_an_access_or_the_consent_goes_through_the_settings", async () => {
    expect(await askedWith([], 1)).toEqual({ sites: [], asked: 1 });
    expect(await askedWith(["https://*/*"], undefined)).toEqual({ sites: [], asked: 1 });
  });
});
