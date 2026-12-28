import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { textSlots } from "@lambe/translation/domain/text/block-translation";
import { parseMarkup } from "@lambe/translation/domain/text/markup";
import { folded, wholeWords } from "./term-match";

export interface GlossaryEntry {
  term: string;
  translation: string;
  target: string;
  site: string;
}

const MAX_PROMPT_TERMS = 24;

const PORT = /:\d+$/;

const identityOf = ({ term }: GlossaryEntry): string => folded(term);

function appliesTo({ site }: GlossaryEntry, host: string): boolean {
  const name = host.replace(PORT, "");

  return site === "" || name === site || name.endsWith(`.${site}`);
}

const isWithin = (language: string, wider: string): boolean =>
  language === wider || language.startsWith(`${wider}-`);

function isSpokenIn({ translation, target }: GlossaryEntry, language: string): boolean {
  const own = target.toLowerCase();

  return translation === "" || isWithin(language, own) || isWithin(own, language);
}

export function glossaryFor(
  entries: GlossaryEntry[],
  host: string,
  target: LanguageCode,
): GlossaryEntry[] {
  const language = target.value.toLowerCase();
  const isExact = (entry: GlossaryEntry): number => Number(entry.target.toLowerCase() === language);
  const closest = entries
    .filter((entry) => appliesTo(entry, host) && isSpokenIn(entry, language))
    .sort((left, right) => left.site.length - right.site.length || isExact(left) - isExact(right));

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
