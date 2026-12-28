import { describe, expect, mock, test } from "bun:test";
import { fakeAccessRules } from "../testing/fake-access-rules";
import { AutoTranslateSiteUseCase } from "./auto-translate-site.use-case";

const SITE = "https://news.example";

async function askedWith(granted: string[], consentAt: number | undefined) {
  const { rules, stored } = fakeAccessRules({ consentAt });
  const askInSettings = mock(async () => {});

  await new AutoTranslateSiteUseCase({
    rules,
    access: { granted: async () => granted },
    askInSettings,
  }).execute(SITE);

  return { sites: stored().sites, asked: askInSettings.mock.calls.length };
}

describe("AutoTranslateSiteUseCase", () => {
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
