import { Option } from "@lambe/kernel/option";
import type { GlossaryEntry } from "@lambe/translation/domain/glossary/glossary";
import { z } from "zod";
import { webUrlOf } from "../access/web-origin";

export const GLOSSARY_TEXT_LIMIT = 80;

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

const WWW = /^www\./;

const wordsSchema = z.string().trim().max(GLOSSARY_TEXT_LIMIT);

const entrySchema = z.object({
  term: wordsSchema.min(1),
  translation: wordsSchema,
  site: z.string(),
}) satisfies z.ZodType<GlossaryEntry>;

export const glossarySchema = z.array(entrySchema);

export function glossarySiteOf(input: string): Option<string> {
  const typed = input.trim();

  if (typed === "") return Option.some("");

  return webUrlOf(HAS_SCHEME.test(typed) ? typed : `https://${typed}`).map(({ hostname }) =>
    hostname.replace(WWW, ""),
  );
}

const isSame = (left: GlossaryEntry, right: GlossaryEntry): boolean =>
  left.site === right.site && left.term.toLowerCase() === right.term.toLowerCase();

export function withoutTerm(glossary: GlossaryEntry[], entry: GlossaryEntry): GlossaryEntry[] {
  return glossary.filter((existing) => !isSame(existing, entry));
}

export function withTerm(glossary: GlossaryEntry[], entry: GlossaryEntry): GlossaryEntry[] {
  return [...withoutTerm(glossary, entry), entry].sort(
    (left, right) => left.term.localeCompare(right.term) || left.site.localeCompare(right.site),
  );
}
