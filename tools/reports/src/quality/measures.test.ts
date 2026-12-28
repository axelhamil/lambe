import { describe, expect, test } from "bun:test";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import {
  checkExpectations,
  checkTags,
  gluedWordsIn,
  isLeftInEnglish,
  measureSegment,
} from "./measures";
import type { QualitySegment } from "./quality-set";

const french = LanguageCode.create("fr").getValue();

const segment = (fields: Partial<QualitySegment>): QualitySegment => ({
  id: "a",
  markup: "Text",
  tags: [],
  terms: [],
  numbers: [],
  negation: false,
  canStaySame: false,
  traps: [],
  ...fields,
});

const answer = (final: string | null) => ({ requests: 1, first: final, final });

const missed = (accepted: string[], text: string | null): boolean =>
  checkExpectations([{ term: "term", accepted }], text).missed.length === 1;

describe("checkExpectations", () => {
  test("finds_a_term_whatever_its_case_plural_spaces_and_apostrophe", () => {
    expect(missed(["pull request"], "Deux Pull Requests ouvertes")).toBe(false);
    expect(missed(["1 250", "1250"], "Environ 1\u202f250 personnes")).toBe(false);
    expect(missed(["période d'essai"], "Votre période d’essai")).toBe(false);
    expect(missed(["12,50 $"], "Il coûte 12,50 $ par mois")).toBe(false);
  });

  test("a_term_inside_a_longer_word_or_number_does_not_count", () => {
    expect(missed(["clé"], "Une clémence")).toBe(true);
    expect(missed(["3 jours"], "Il y a 13 jours")).toBe(true);
    expect(missed(["21"], "En 2100")).toBe(true);
  });

  test("a_failed_segment_misses_everything", () => {
    expect(missed(["fork"], null)).toBe(true);
  });
});

describe("checkTags", () => {
  const source = "See <g1>the <g2>guide</g2></g1> and <x3/>.";

  test("lists_the_tags_missing_from_the_answer", () => {
    expect(checkTags(source, "Voir <g1>le guide</g1> et .")).toEqual({
      total: 3,
      missed: ["g2", "x3"],
    });
  });

  test("reads_a_malformed_answer_like_the_engine_does", () => {
    expect(checkTags(source, "Voir < g1 >le <g2>guide</g2></g1> et <x3>.").missed).toEqual([]);
    expect(checkTags(source, "Voir <g1>le guide et <x3/>.").missed).toEqual(["g1", "g2"]);
  });
});

describe("isLeftInEnglish", () => {
  test("flags_a_copy_and_an_english_sentence_in_the_middle_of_french", () => {
    expect(isLeftInEnglish("Sign in", "Sign in", false)).toBe(true);
    expect(isLeftInEnglish("A. B.", "Le pain est prêt. You can open the oven.", false)).toBe(true);
  });

  test("accepts_french_with_english_terms_and_text_that_can_stay_the_same", () => {
    expect(isLeftInEnglish("Open it", "Ouvrez une pull request dans le dépôt.", false)).toBe(false);
    expect(isLeftInEnglish("Bon appétit !", "Bon appétit !", true)).toBe(false);
  });
});

describe("gluedWordsIn", () => {
  test("flags_a_lost_space_and_leaves_the_words_of_the_source_alone", () => {
    expect(gluedWordsIn("The path. They vary.", "Les sentiers.Ils varient")).toEqual([
      "sentiers.Ils",
    ]);
    expect(gluedWordsIn("Open JavaScript, now", "Ouvrez JavaScript, vite")).toEqual([]);
  });
});

describe("measureSegment", () => {
  test("a_lost_negation_is_seen_and_a_restriction_is_not_one", () => {
    const lost = (final: string) =>
      measureSegment(segment({ negation: true }), answer(final), french).negations.missed.length;

    expect(lost("N'ajoutez pas encore le sel.")).toBe(0);
    expect(lost("Ajoutez le sel.")).toBe(1);
    expect(lost("Il n'y a que du sel.")).toBe(1);
  });

  test("the_first_reply_is_judged_on_the_tags_that_were_sent", () => {
    const { tagsAtFirst, tagsAtEnd } = measureSegment(
      segment({ markup: "<x1/> Read <g2>this</g2><x3/>", tags: ["link"] }),
      { requests: 2, first: "Lisez ceci", final: "<x1/> Lisez <g2>ceci</g2><x3/>" },
      french,
    );

    expect(tagsAtFirst).toEqual({ total: 1, missed: ["g2"] });
    expect(tagsAtEnd).toEqual({ total: 3, missed: [] });
  });

  test("only_a_failed_segment_sent_with_tags_goes_to_the_fallback", () => {
    const fallback = (markup: string, final: string | null) =>
      measureSegment(segment({ markup }), answer(final), french).fallback;

    expect(fallback("Read <g1>this</g1> now", null)).toBe(true);
    expect(fallback("<g1>Read this</g1>", null)).toBe(false);
    expect(fallback("Read <g1>this</g1> now", "Lisez ceci")).toBe(false);
  });
});
