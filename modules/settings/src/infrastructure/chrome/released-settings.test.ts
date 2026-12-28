import { expect, test } from "bun:test";
import { defaultSettings } from "../../domain/settings";
import { fakeStorageArea } from "../testing/fake-storage-area";
import { SETTINGS_KEY, SettingsStore } from "./settings-store";

const SAVED_BY_0_1_0 = {
  version: 1,
  consentAt: 1786000000000,
  provider: {
    kind: "openai-compatible",
    baseUrl: "https://llm.example.com:8443/v1",
    model: "qwen3:8b",
    concurrency: 8,
    timeoutMs: 120000,
  },
  target: "pt-BR",
  recentTargets: ["pt-BR", "de", "pt-BR"],
  bubbleEverywhere: false,
  youtube: true,
  captionStyle: { size: "large", background: "light", place: { x: 0.5, y: 0.8 } },
  captionStart: {
    always: false,
    channels: [{ id: "UCAuUUnT6oDeKwE6v1NGQxug", name: "TED" }],
  },
  sites: [
    { origin: "https://news.example.com", autoTranslate: true, hideBubble: false },
    { origin: "http://localhost:3000", autoTranslate: false, hideBubble: true },
  ],
  prompt: "Stay formal.",
  debug: true,
};

const SAVED_BY_0_1_5 = {
  ...SAVED_BY_0_1_0,
  dotPlace: { side: "left", height: 0.1 },
  passageKey: "control",
  pageView: "bilingual",
  glossary: [
    { term: "Kubernetes", translation: "", target: "", site: "" },
    { term: "pull request", translation: "demande de tirage", target: "fr", site: "github.com" },
  ],
};

interface Loaded {
  settings: unknown;
  problem: unknown;
  writes: unknown[];
}

async function loadSaved(saved: unknown): Promise<Loaded> {
  const storage = fakeStorageArea({ [SETTINGS_KEY]: saved });
  const { settings, problem } = await new SettingsStore(storage.area, "en").load();

  return { settings, problem: problem.toUndefined(), writes: storage.writes };
}

test("settings_saved_by_0_1_0_load_with_the_defaults_of_what_came_later", async () => {
  const loaded = await loadSaved(SAVED_BY_0_1_0);

  expect(loaded.problem).toBeUndefined();
  expect(loaded.settings).toEqual({
    ...SAVED_BY_0_1_0,
    dotPlace: { side: "right", height: 0.42 },
    passageKey: "off",
    pageView: "translation",
    glossary: [],
  });
  expect(loaded.writes).toEqual([]);
});

test("settings_saved_by_0_1_5_load_as_they_were_written", async () => {
  const loaded = await loadSaved(SAVED_BY_0_1_5);

  expect(loaded.problem).toBeUndefined();
  expect(loaded.settings).toEqual(SAVED_BY_0_1_5);
  expect(loaded.writes).toEqual([]);
});

test("settings_saved_before_the_glossary_keep_every_choice", async () => {
  const { glossary: _, ...older } = { ...defaultSettings("en"), target: "de", prompt: "Formal." };
  const store = new SettingsStore(fakeStorageArea({ [SETTINGS_KEY]: older }).area, "en");
  const { settings, problem } = await store.load();

  expect(problem.isNone()).toBe(true);
  expect(settings).toEqual({ ...older, glossary: [] });
});
