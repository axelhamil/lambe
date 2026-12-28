import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { readableLength } from "../layout/reading-speed";
import type { TimeSpan } from "../sentence/caption-track";
import { type FactWords, factWordsFor } from "./fact-words";

export interface LongCaption {
  source: string;
  text: string;
  maxLength: number;
}

const ASKED_LENGTH_RATIO = 0.9;

const WORTHWHILE_RATIO = 0.9;

const GUTTED_RATIO = 0.6;

const STEM_LENGTH = 4;

const WORD = /[\p{L}\p{N}]+/gu;

const CAPITALIZED = /\p{Lu}[\p{L}\p{N}]+/gu;

const CAPITALIZED_INSIDE = /(?<=[\p{L}\p{N},;]["'’“«(\s]*)\p{Lu}[\p{L}\p{N}]+/gu;

function wordsOf(text: string): string[] {
  return text.toLowerCase().match(WORD) ?? [];
}

function numbersOf(words: string[], { numbers }: FactWords): Set<string> {
  return new Set(
    words.flatMap((word) => numbers.get(word) ?? (/^\p{N}/u.test(word) ? [word] : [])),
  );
}

export function hasNegation(text: string, { negations, restriction }: FactWords): boolean {
  const affirmed = restriction === undefined ? text : text.replace(restriction, " ");

  return wordsOf(affirmed).some((word) => negations.has(word));
}

function namesOf({ source, text }: LongCaption): string[] {
  const inSource = new Set(source.match(CAPITALIZED) ?? []);
  const shared = (text.match(CAPITALIZED) ?? []).filter((word) => inSource.has(word));

  return [...shared, ...(text.match(CAPITALIZED_INSIDE) ?? [])].map((name) => name.toLowerCase());
}

function sameSet(first: Set<string>, second: Set<string>): boolean {
  return first.size === second.size && first.isSubsetOf(second);
}

function stemsOf(words: string[]): Set<string> {
  return new Set(
    words.filter((word) => word.length >= STEM_LENGTH).map((word) => word.slice(0, STEM_LENGTH)),
  );
}

function keepsFacts(shorter: string, caption: LongCaption, facts: FactWords): boolean {
  const kept = wordsOf(shorter);
  const wanted = wordsOf(caption.text);

  if (!sameSet(numbersOf(kept, facts), numbersOf(wanted, facts))) return false;

  if (hasNegation(shorter, facts) !== hasNegation(caption.text, facts)) return false;

  if (!namesOf(caption).every((name) => kept.includes(name))) return false;

  return !stemsOf(kept).isDisjointFrom(stemsOf(wanted));
}

function isWorthwhile(shorter: string, { text, maxLength }: LongCaption): boolean {
  if (shorter.length < maxLength * GUTTED_RATIO) return false;

  if (shorter.length >= text.length) return false;

  return shorter.length <= maxLength || shorter.length <= text.length * WORTHWHILE_RATIO;
}

export function askedLength(slot: TimeSpan): number {
  return Math.max(1, Math.floor(readableLength(slot) * ASKED_LENGTH_RATIO));
}

export function canCheckMeaning(language: LanguageCode): boolean {
  return factWordsFor(language).isSome();
}

export function isBetterShort(
  shorter: string,
  caption: LongCaption,
  language: LanguageCode,
): boolean {
  if (!isWorthwhile(shorter, caption)) return false;

  return factWordsFor(language)
    .map((facts) => keepsFacts(shorter, caption, facts))
    .unwrapOr(false);
}
