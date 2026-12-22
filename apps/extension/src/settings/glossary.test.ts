import { describe, expect, test } from "bun:test";
import { glossarySiteOf, withoutTerm, withTerm } from "./glossary";
import { defaultSettings } from "./settings";
import { SETTINGS_KEY, SettingsStore } from "./settings-store";
import { fakeStorageArea } from "./testing/fake-storage-area";

describe("glossary settings", () => {
  test("settings_saved_before_the_glossary_keep_every_choice", async () => {
    const { glossary: _, ...older } = { ...defaultSettings("en"), target: "de", prompt: "Formal." };
    const store = new SettingsStore(fakeStorageArea({ [SETTINGS_KEY]: older }).area, "en");
    const { settings, problem } = await store.load();

    expect(problem.isNone()).toBe(true);
    expect(settings).toEqual({ ...older, glossary: [] });
  });

  test("reads_a_site_from_a_domain_or_an_address", () => {
    expect(glossarySiteOf(" ").unwrap()).toBe("");
    expect(glossarySiteOf("https://www.GitHub.com/lambe?tab=1").unwrap()).toBe("github.com");
    expect(glossarySiteOf("localhost:3000").unwrap()).toBe("localhost");
    expect(glossarySiteOf("not a site").isNone()).toBe(true);
  });

  test("adding_a_term_again_replaces_it_for_its_site_only", () => {
    const everywhere = { term: "Fork", translation: "", target: "", site: "" };
    const onSite = { term: "fork", translation: "copie", target: "fr", site: "github.com" };
    const changed = { term: "fork", translation: "fourche", target: "fr", site: "" };

    expect(withTerm(withTerm([everywhere], onSite), changed)).toEqual([changed, onSite]);
  });

  test("a_term_has_one_translation_per_language_until_it_is_kept_everywhere", () => {
    const french = { term: "fork", translation: "fourche", target: "fr", site: "" };
    const german = { term: "fork", translation: "Gabel", target: "de", site: "" };
    const kept = { term: "fork", translation: "", target: "", site: "" };

    expect(withTerm(withTerm([], french), german)).toEqual([german, french]);
    expect(withoutTerm([german, french], french)).toEqual([german]);
    expect(withTerm([german, french], kept)).toEqual([kept]);
  });
});
