import { z } from "zod";
import { textSlots } from "../../src/domain/block/block-translation";
import { LanguageCode } from "../../src/domain/language/value-objects/language-code.vo";
import { parseMarkup } from "../../src/domain/markup/markup";

const TAG_KINDS = ["link", "code", "bold", "nested", "note", "image"] as const;

const TRAPS = ["unit", "name", "you", "french", "instruction"] as const;

const text = z.string().min(1);

const languageSchema = text.transform((value, context) =>
  LanguageCode.create(value).match({
    ok: (language) => language,
    fail: () => {
      context.addIssue(`${value} is not a language code.`);

      return z.NEVER;
    },
  }),
);

const expectationSchema = z.strictObject({ term: text, accepted: z.array(text).min(1) });

export type Expectation = z.infer<typeof expectationSchema>;

export function plainTextOf(markup: string): string {
  return textSlots(parseMarkup(markup).unwrapOr([])).join("");
}

const segmentSchema = z
  .strictObject({
    id: text,
    markup: text.refine((markup) => parseMarkup(markup).isSuccess, "The markup is malformed."),
    tags: z.array(z.enum(TAG_KINDS)).default([]),
    terms: z.array(expectationSchema).default([]),
    numbers: z.array(expectationSchema).default([]),
    negation: z.boolean().default(false),
    canStaySame: z.boolean().default(false),
    traps: z.array(z.enum(TRAPS)).default([]),
  })
  .refine(({ markup, tags }) => /<[gx]\d/.test(markup) === tags.length > 0, {
    message: "The kinds of tags do not match the markup.",
  })
  .superRefine(({ markup, terms, numbers }, context) => {
    const source = plainTextOf(markup);

    for (const { term } of [...terms, ...numbers]) {
      if (!source.includes(term)) context.addIssue(`"${term}" is not in the segment.`);
    }
  });

export type QualitySegment = z.infer<typeof segmentSchema>;

const glossaryEntrySchema = z.strictObject({
  term: text,
  translation: z.string().default(""),
  site: z.string().default(""),
});

const pageSchema = z.strictObject({
  host: text,
  title: text,
  description: text,
  headings: z.array(text),
  surroundings: z.strictObject({ section: z.string(), previous: z.string() }).optional(),
  segments: z.array(segmentSchema).min(1),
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
    glossary: z.array(glossaryEntrySchema).default([]),
    pages: z.array(pageSchema).min(1),
  })
  .refine((set) => areUnique(segmentsOf(set).map(({ id }) => id)), "Two segments share an id.")
  .refine(
    (set) => areUnique(segmentsOf(set).map(({ markup }) => plainTextOf(markup))),
    "Two segments share a text.",
  );

export type QualitySet = z.infer<typeof qualitySetSchema>;
