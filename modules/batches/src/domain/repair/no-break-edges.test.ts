import { expect, test } from "bun:test";
import { parseMarkup, toMarkup } from "@lambe/translation/domain/text/markup";
import { keepNoBreakEdges } from "./no-break-edges";

const kept = (source: string, translated: string): string =>
  toMarkup(keepNoBreakEdges(parseMarkup(source).getValue(), parseMarkup(translated).getValue()));

test.each([
  [
    "<g1>An error</g1><g2>\u00a0#1288</g2>",
    "<g1>Une erreur</g1><g2> #1288</g2>",
    "<g1>Une erreur</g1><g2>\u00a0#1288</g2>",
  ],
  [
    "<g1>An error</g1><g2>\u00a0#1288</g2>",
    "<g1>Une erreur</g1><g2>#1288</g2>",
    "<g1>Une erreur</g1><g2>\u00a0#1288</g2>",
  ],
  [
    "<g1>12\u00a0</g1><g2>issues</g2>",
    "<g1>12</g1><g2>tickets</g2>",
    "<g1>12\u00a0</g1><g2>tickets</g2>",
  ],
  [
    "<g1>Page</g1>\u00a0<g2>12</g2> of the book",
    "<g1>Page</g1> <g2>12</g2> du livre",
    "<g1>Page</g1>\u00a0<g2>12</g2> du livre",
  ],
  ["<g1>Page</g1>\u00a0<g2>12</g2>", "<g2>12</g2>, <g1>page</g1>", "<g2>12</g2>, <g1>page</g1>"],
  ["An <g1>ordinary</g1> space", "Une espace <g1>ordinaire</g1>", "Une espace <g1>ordinaire</g1>"],
])("a_no_break_space_at_the_edge_of_a_text_stays_one: %s", (source, translated, expected) => {
  expect(kept(source, translated)).toBe(expected);
});
