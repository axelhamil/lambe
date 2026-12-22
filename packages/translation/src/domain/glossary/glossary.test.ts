import { describe, expect, test } from "bun:test";
import { entriesIn, type GlossaryEntry, glossaryFor } from "./glossary";

const entry = (term: string, translation = "", site = ""): GlossaryEntry => ({
  term,
  translation,
  site,
});

const termsIn = (glossary: GlossaryEntry[], ...markups: string[]): string[] =>
  entriesIn(glossaryFor(glossary, "a.example"), markups).map(({ term }) => term);

describe("glossary", () => {
  test("the_entry_of_a_site_wins_over_the_one_for_every_site", () => {
    const glossary = [entry("Branch", "succursale", "bank.example"), entry("branch")];
    const translationAt = (host: string): string[] =>
      glossaryFor(glossary, host).map(({ translation }) => translation);

    expect(translationAt("www.bank.example:8080")).toEqual(["succursale"]);
    expect(translationAt("notbank.example")).toEqual([""]);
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
