import { Option } from "@lambe/kernel/option";
import { webUrlOf } from "@lambe/translation/domain/web/web-url";
import { z } from "zod/mini";

export const GLOSSARY_TEXT_LIMIT = 80;

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

const WWW = /^www\./;

const wordsSchema = z.string().check(z.trim(), z.maxLength(GLOSSARY_TEXT_LIMIT));

const entrySchema = z.object({
  term: wordsSchema.check(z.minLength(1)),
  translation: wordsSchema,
  target: z.string(),
  site: z.string(),
});

export type GlossaryEntry = z.output<typeof entrySchema>;

export const glossarySchema = z.array(entrySchema);

export function glossarySiteOf(input: string): Option<string> {
  const typed = input.trim();

  if (typed === "") return Option.some("");

  return webUrlOf(HAS_SCHEME.test(typed) ? typed : `https://${typed}`).map(({ hostname }) =>
    hostname.replace(WWW, ""),
  );
}

export function glossaryEntryOf(
  words: Omit<GlossaryEntry, "target">,
  target: string,
): GlossaryEntry {
  const translation = words.translation.trim();

  return {
    term: words.term.trim(),
    translation,
    target: translation === "" ? "" : target,
    site: words.site,
  };
}

const isSameTerm = (left: GlossaryEntry, right: GlossaryEntry): boolean =>
  left.site === right.site && left.term.toLowerCase() === right.term.toLowerCase();

const replaces = (entry: GlossaryEntry, existing: GlossaryEntry): boolean =>
  isSameTerm(entry, existing) &&
  (entry.target === existing.target || entry.target === "" || existing.target === "");

export function withoutTerm(glossary: GlossaryEntry[], entry: GlossaryEntry): GlossaryEntry[] {
  return glossary.filter((existing) => !replaces(entry, existing));
}

export function withTerm(glossary: GlossaryEntry[], entry: GlossaryEntry): GlossaryEntry[] {
  return [...withoutTerm(glossary, entry), entry].sort(
    (left, right) =>
      left.term.localeCompare(right.term) ||
      left.site.localeCompare(right.site) ||
      left.target.localeCompare(right.target),
  );
}
