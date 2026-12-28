import { describe, expect, test } from "bun:test";
import { matchesIn, searchable } from "./transcript-search";

const found = (text: string, query: string): string[] =>
  matchesIn(searchable(text), query).map(({ start, end }) => text.slice(start, end));

describe("transcript search", () => {
  test("accents_case_ligatures_and_special_spaces_are_ignored", () => {
    expect(found("L’Été à cœur ouvert", "l'ete")).toEqual(["L’Été"]);
    expect(found("L’Été à cœur ouvert", "COEUR")).toEqual(["cœur"]);
    expect(found("L’Été à cœur ouvert", "oe")).toEqual(["œ"]);
    expect(found("Pourquoi\u00a0?", "quoi ?")).toEqual(["quoi\u00a0?"]);
    expect(found("E\u0301te\u0301 en été", " été ")).toEqual(["E\u0301te\u0301", "été"]);
  });

  test("letters_that_differ_by_more_than_an_accent_stay_apart", () => {
    expect(found("か", "が")).toEqual([]);
    expect(found("👍 oui", "OUI")).toEqual(["oui"]);
  });

  test("an_empty_query_matches_nothing", () => {
    expect(found("Bonjour", "  ")).toEqual([]);
  });
});
