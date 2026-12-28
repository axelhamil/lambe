import { describe, expect, test } from "bun:test";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { entriesIn, type GlossaryEntry, glossaryFor } from "./glossary";

const language = (code: string): LanguageCode => LanguageCode.create(code).getValue();

const entry = (term: string, translation = "", site = "", target = "fr"): GlossaryEntry => ({
  term,
  translation,
  target: translation === "" ? "" : target,
  site,
});

const termsIn = (glossary: GlossaryEntry[], ...markups: string[]): string[] =>
  entriesIn(glossaryFor(glossary, "a.example", language("fr")), markups).map(({ term }) => term);

describe("glossary", () => {
  test("the_entry_of_a_site_wins_over_the_one_for_every_site", () => {
    const glossary = [entry("Branch", "succursale", "bank.example"), entry("branch")];
    const translationAt = (host: string): string[] =>
      glossaryFor(glossary, host, language("fr")).map(({ translation }) => translation);

    expect(translationAt("www.bank.example:8080")).toEqual(["succursale"]);
    expect(translationAt("notbank.example")).toEqual([""]);
  });

  test("a_translation_holds_for_its_language_only_and_a_kept_term_for_all", () => {
    const glossary = [
      entry("chat", "discussion"),
      entry("issue", "Vorgang", "", "de"),
      entry("issue", "ticket"),
      entry("seat", "assento", "", "pt-BR"),
      entry("fork"),
    ];
    const wordsIn = (code: string): string[] =>
      glossaryFor(glossary, "a.example", language(code)).map(
        ({ term, translation }) => translation || term,
      );

    expect(wordsIn("fr-CA")).toEqual(["ticket", "discussion", "fork"]);
    expect(wordsIn("de")).toEqual(["Vorgang", "fork"]);
    expect(wordsIn("pt-PT")).toEqual(["fork"]);
    expect(wordsIn("pt-br")).toEqual(["fork", "assento"]);
  });

  test("the_translation_of_the_exact_language_wins_over_a_wider_one", () => {
    const glossary = [entry("seat", "lugar", "", "pt"), entry("seat", "assento", "", "pt-BR")];
    const seatIn = (code: string): string[] =>
      [glossary, glossary.toReversed()].flatMap((entries) =>
        glossaryFor(entries, "a.example", language(code)).map(({ translation }) => translation),
      );

    expect(seatIn("pt-BR")).toEqual(["assento", "assento"]);
    expect(seatIn("pt")).toEqual(["lugar", "lugar"]);
  });

  test("finds_a_term_in_the_plural_in_any_case_and_across_tags", () => {
    const glossary = [entry("pull request"), entry("C++"), entry("分支")];

    expect(termsIn(glossary, "Pull <g1>Requests</g1>")).toEqual(["pull request"]);
    expect(termsIn(glossary, "Written in C++.", "切换分支。")).toEqual(["C++", "分支"]);
  });

  test("ignores_a_term_inside_another_word_or_a_longer_term", () => {
    const glossary = [entry("request"), entry("pull request"), entry("log")];

    expect(termsIn(glossary, "Open a pull request in the catalog.")).toEqual(["pull request"]);
    expect(termsIn(glossary, "A pull request is a request.")).toEqual(["pull request", "request"]);
  });
});
