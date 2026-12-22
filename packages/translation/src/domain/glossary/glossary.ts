import { textSlots } from "../block/block-translation";
import { parseMarkup } from "../markup/markup";
import { folded, wholeWords } from "../markup/term-match";

export interface GlossaryEntry {
  term: string;
  translation: string;
  site: string;
}

const MAX_PROMPT_TERMS = 24;

const PORT = /:\d+$/;

const identityOf = ({ term }: GlossaryEntry): string => folded(term);

function appliesTo({ site }: GlossaryEntry, host: string): boolean {
  const name = host.replace(PORT, "");

  return site === "" || name === site || name.endsWith(`.${site}`);
}

export function glossaryFor(entries: GlossaryEntry[], host: string): GlossaryEntry[] {
  const closest = entries
    .filter((entry) => appliesTo(entry, host))
    .sort((left, right) => left.site.length - right.site.length);

  return [...new Map(closest.map((entry) => [identityOf(entry), entry])).values()].sort(
    (left, right) =>
      right.term.length - left.term.length || left.term.localeCompare(right.term, "en"),
  );
}

export function entriesIn(glossary: GlossaryEntry[], markups: string[]): GlossaryEntry[] {
  if (glossary.length === 0) return [];

  let left = markups
    .map((markup) => folded(textSlots(parseMarkup(markup).unwrapOr([])).join("")))
    .join("\n");

  return glossary
    .filter((entry) => {
      const without = left.replace(wholeWords(entry.term), "\n");
      const isPresent = without !== left;

      left = without;

      return isPresent;
    })
    .slice(0, MAX_PROMPT_TERMS);
}

export function glossaryIdOf(entries: GlossaryEntry[]): string {
  if (entries.length === 0) return "";

  return JSON.stringify(entries.map(({ term, translation }) => [term, translation]));
}
