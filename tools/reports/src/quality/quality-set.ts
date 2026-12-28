import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { textSlots } from "@lambe/translation/domain/text/block-translation";
import { parseMarkup } from "@lambe/translation/domain/text/markup";
import { z } from "zod/mini";

const TAG_KINDS = ["link", "code", "bold", "nested", "note", "image"] as const;

const TRAPS = ["unit", "name", "you", "french", "instruction"] as const;

const text = z.string().check(z.minLength(1));

const languageSchema = z.pipe(
  text.check(
    z.refine((value) => LanguageCode.create(value).isSuccess, {
      error: ({ input }) => `${input} is not a language code.`,
    }),
  ),
  z.transform((value) => LanguageCode.create(value).getValue()),
);

const expectationSchema = z.strictObject({
  term: text,
  accepted: z.array(text).check(z.minLength(1)),
});

export type Expectation = z.infer<typeof expectationSchema>;

export function plainTextOf(markup: string): string {
  return textSlots(parseMarkup(markup).unwrapOr([])).join("");
}

const segmentSchema = z
  .strictObject({
    id: text,
    markup: text.check(
      z.refine((markup) => parseMarkup(markup).isSuccess, "The markup is malformed."),
    ),
    tags: z._default(z.array(z.enum(TAG_KINDS)), []),
    terms: z._default(z.array(expectationSchema), []),
    numbers: z._default(z.array(expectationSchema), []),
    negation: z._default(z.boolean(), false),
    canStaySame: z._default(z.boolean(), false),
    traps: z._default(z.array(z.enum(TRAPS)), []),
  })
  .check(
    z.refine(({ markup, tags }) => /<[gx]\d/.test(markup) === tags.length > 0, {
      message: "The kinds of tags do not match the markup.",
    }),
  )
  .check(
    z.superRefine(({ markup, terms, numbers }, context) => {
      const source = plainTextOf(markup);

      for (const { term } of [...terms, ...numbers]) {
        if (!source.includes(term)) context.addIssue(`"${term}" is not in the segment.`);
      }
    }),
  );

export type QualitySegment = z.infer<typeof segmentSchema>;

const glossaryEntrySchema = z.strictObject({
  term: text,
  translation: z._default(z.string(), ""),
  site: z._default(z.string(), ""),
});

const pageSchema = z.strictObject({
  host: text,
  title: text,
  description: text,
  headings: z.array(text),
  surroundings: z.optional(z.strictObject({ section: z.string(), previous: z.string() })),
  segments: z.array(segmentSchema).check(z.minLength(1)),
});

export type QualityPage = z.infer<typeof pageSchema>;

function areUnique(values: string[]): boolean {
  return new Set(values).size === values.length;
}

export function segmentsOf({ pages }: { pages: QualityPage[] }): QualitySegment[] {
  return pages.flatMap(({ segments }) => segments);
}

export const qualitySetSchema = z
  .strictObject({
    source: languageSchema,
    target: languageSchema,
    glossary: z._default(z.array(glossaryEntrySchema), []),
    pages: z.array(pageSchema).check(z.minLength(1)),
  })
  .check(
    z.refine((set) => areUnique(segmentsOf(set).map(({ id }) => id)), "Two segments share an id."),
    z.refine(
      (set) => areUnique(segmentsOf(set).map(({ markup }) => plainTextOf(markup))),
      "Two segments share a text.",
    ),
  );

export type QualitySet = z.infer<typeof qualitySetSchema>;
