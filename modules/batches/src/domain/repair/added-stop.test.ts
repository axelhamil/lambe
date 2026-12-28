import { describe, expect, test } from "bun:test";
import { parseMarkup, toMarkup } from "@lambe/translation/domain/text/markup";
import { withoutAddedStop } from "./added-stop";

const finished = (source: string, translated: string): string =>
  toMarkup(withoutAddedStop(parseMarkup(source).getValue(), parseMarkup(translated).getValue()));

describe("a full stop the source does not have", () => {
  test.each([
    ["Cairn", "Cairn.", "Cairn"],
    [
      "merged 5 commits into main from",
      "a fusionné 5 commits dans main à partir de.",
      "a fusionné 5 commits dans main à partir de",
    ],
    ["commented last week", "a commenté la semaine dernière .", "a commenté la semaine dernière"],
    ["Version 2", "Version 2.", "Version 2"],
    ["Appendix B", "Annexe B.", "Annexe B"],
    ["Settings (advanced)", "Réglages (avancés).", "Réglages (avancés)"],
    ["The “quiet” mode", "Le mode « discret. »", "Le mode « discret »"],
    [
      "Read <g1>the docs</g1>",
      "Lisez <g1>la documentation</g1>.",
      "Lisez <g1>la documentation</g1>",
    ],
    [
      "Read <g1>the docs</g1>",
      "Lisez <g1>la documentation.</g1>",
      "Lisez <g1>la documentation</g1>",
    ],
    ["Use <x1/> now", "Utilisez maintenant <x1/>.", "Utilisez maintenant <x1/>"],
    ["Settings", "设置。", "设置"],
    ["Settings", "設定。", "設定"],
    ["設定", "Settings.", "Settings"],
    ["and the river that never", "et la rivière qui jamais.", "et la rivière qui jamais"],
  ])("is_removed: %s", (source, translated, expected) => {
    expect(finished(source, translated)).toBe(expected);
  });

  test.each([
    ["It rains.", "Il pleut."],
    ["It rains!", "Il pleut."],
    ["He said “it rains.”", "Il a dit « il pleut »."],
    ["設定します。", "I will set it."],
    ["Loading", "Chargement..."],
    ["Loading", "Chargement…"],
    ["Loading", "加载。。"],
    ["Rivers, lakes and so on", "Rivières, lacs, etc."],
    ["Rivers, lakes and so on", "Flüsse, Seen usw."],
    ["Made in the United States", "Fabriqué aux U.S.A."],
    ["for example", "z. B."],
    ["for example", "p. ex."],
    ["for example", "т. д."],
    ["Dear Sir", "Cher M."],
    ["Place: 3rd", "Platz: 3."],
    ["Note:", "Remarque."],
    ["Rivers that rise at night", "Les rivières montent. Elles débordent la nuit."],
    ["Stop", "."],
  ])("is_kept_when_it_means_something: %s", (source, translated) => {
    expect(finished(source, translated)).toBe(translated);
  });
});
