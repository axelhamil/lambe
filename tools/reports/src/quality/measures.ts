import { hasNegation } from "@lambe/captions/domain/shortening/caption-shortening";
import { factWordsFor } from "@lambe/captions/domain/shortening/fact-words";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { peelEdges } from "@lambe/translation/domain/text/edge-shell";
import { withoutEmptyGroups } from "@lambe/translation/domain/text/empty-groups";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { parseMarkup, toMarkup } from "@lambe/translation/domain/text/markup";
import { parseTolerant } from "@lambe/translation/domain/text/tolerant-markup";
import { z } from "zod/mini";
import { type Expectation, plainTextOf, type QualitySegment } from "./quality-set";

const count = z.number().check(z.int(), z.nonnegative());

const checkSchema = z.object({ total: count, missed: z.array(z.string()) });

export type Check = z.infer<typeof checkSchema>;

export const measuresSchema = z.object({
  requests: count,
  fallback: z.boolean(),
  tagsAtFirst: checkSchema,
  tagsAtEnd: checkSchema,
  terms: checkSchema,
  numbers: checkSchema,
  negations: checkSchema,
  leftInSource: z.boolean(),
  gluedWords: z.array(z.string()),
});

export type Measures = z.infer<typeof measuresSchema>;

export interface Answer {
  requests: number;
  first: string | null;
  final: string | null;
}

function wordSet(list: string): Set<string> {
  return new Set(list.split(" "));
}

const ENGLISH_WORDS = wordSet(
  "the and of to is are was were you your with this that it its for from when not be by if will can has have which they we",
);

const FRENCH_WORDS = wordSet(
  "le la les l un une des du de d et est sont était vous votre vos avec ce cette ces il elle pour dans sur que qui ne n pas au aux en à par si nous se s",
);

const WORD = /\p{L}+/gu;

const SENTENCE_END = /(?<=[.!?:])\s+/u;

const REGEXP_SIGNS = /[.*+?^${}()|[\]\\]/g;

const PLURAL = "(?:e?s|x)?";

function normalized(text: string): string {
  return text.replaceAll("’", "'").replace(/\s+/gu, " ").trim();
}

function patternOf(accepted: string): RegExp {
  const escaped = normalized(accepted).replace(REGEXP_SIGNS, "\\$&");

  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}${PLURAL}(?![\\p{L}\\p{N}])`, "iu");
}

export function checkExpectations(expectations: Expectation[], text: string | null): Check {
  const shown = normalized(text ?? "");
  const missed = expectations.filter(
    ({ accepted }) => !accepted.some((variant) => patternOf(variant).test(shown)),
  );

  return { total: expectations.length, missed: missed.map(({ term }) => term) };
}

function wordsIn(sentence: string, words: Set<string>): number {
  return (sentence.toLowerCase().match(WORD) ?? []).filter((word) => words.has(word)).length;
}

function isEnglish(sentence: string): boolean {
  return wordsIn(sentence, ENGLISH_WORDS) > wordsIn(sentence, FRENCH_WORDS);
}

export function isLeftInEnglish(source: string, text: string, canStaySame: boolean): boolean {
  if (!canStaySame && normalized(source) === normalized(text)) return true;

  return normalized(text).split(SENTENCE_END).some(isEnglish);
}

const GLUED = /\p{L}*\p{Ll}(?:[.,;:!?)]\p{L}|\p{Lu})\p{L}*/gu;

export function gluedWordsIn(source: string, text: string): string[] {
  return (text.match(GLUED) ?? []).filter((word) => !source.includes(word));
}

function tagsIn(nodes: InlineNode[]): string[] {
  return nodes.flatMap((node) => {
    if (node.kind === "text") return [];

    if (node.kind === "atom") return [`x${node.key}`];

    return [`g${node.key}`, ...tagsIn(node.children)];
  });
}

export function checkTags(source: string, answer: string | null): Check {
  const expected = tagsIn(parseMarkup(source).unwrapOr([]));
  const present = new Set(tagsIn(parseTolerant(answer ?? "")));

  return { total: expected.length, missed: expected.filter((tag) => !present.has(tag)) };
}

export function sentMarkupOf(markup: string): string {
  const { core } = peelEdges(parseMarkup(markup).unwrapOr([]));

  return toMarkup(withoutEmptyGroups(core));
}

function checkNegation(expected: boolean, text: string | null, target: LanguageCode): Check {
  if (!expected) return { total: 0, missed: [] };

  const kept = factWordsFor(target)
    .map((facts) => text !== null && hasNegation(text, facts))
    .unwrapOr(false);

  return { total: 1, missed: kept ? [] : ["negation"] };
}

export function measureSegment(
  segment: QualitySegment,
  { requests, first, final }: Answer,
  target: LanguageCode,
): Measures {
  const { markup, terms, numbers, negation, canStaySame } = segment;
  const text = final === null ? null : plainTextOf(final);
  const tagsAtFirst = checkTags(sentMarkupOf(markup), first);

  return {
    requests,
    fallback: final === null && tagsAtFirst.total > 0,
    tagsAtFirst,
    tagsAtEnd: checkTags(markup, final),
    terms: checkExpectations(terms, text),
    numbers: checkExpectations(numbers, text),
    negations: checkNegation(negation, text, target),
    gluedWords: gluedWordsIn(plainTextOf(markup), text ?? ""),
    leftInSource: text !== null && isLeftInEnglish(plainTextOf(markup), text, canStaySame),
  };
}
