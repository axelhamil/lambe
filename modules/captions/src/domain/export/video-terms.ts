import type { KnownLine, VideoBrief } from "@lambe/translation/domain/contract/content-brief";

export interface KnownLinesQuery {
  asked: string[];
  topics: string[];
  known: KnownLine[];
}

const MAX_TOPICS = 12;

const MAX_KNOWN_LINES = 4;

const MAX_PAIR_LENGTH = 200;

const MIN_TERM_LENGTH = 4;

const MIN_UNSPACED_TERM_LENGTH = 2;

const WORD = /[\p{L}\p{M}\p{N}]+/gu;

const NAME_OR_WORD =
  /\p{Lu}[\p{L}\p{M}\p{N}]*(?: \p{Lu}[\p{L}\p{M}\p{N}]*){1,3}|[\p{L}\p{M}\p{N}]+/gu;

const PLURAL = /s$/;

const UNSPACED_SCRIPT =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}]/u;

const wordSegmenter = new Intl.Segmenter(undefined, { granularity: "word" });

function wordsOf(text: string): string[] {
  return (text.match(WORD) ?? []).flatMap((run) =>
    UNSPACED_SCRIPT.test(run)
      ? Array.from(wordSegmenter.segment(run), ({ segment }) => segment)
      : [run],
  );
}

function normalized(word: string): string {
  return word.toLowerCase().replace(PLURAL, "");
}

function isTerm(word: string): boolean {
  return word.length >= (UNSPACED_SCRIPT.test(word) ? MIN_UNSPACED_TERM_LENGTH : MIN_TERM_LENGTH);
}

function termsOf(text: string): string[] {
  return wordsOf(text).filter(isTerm).map(normalized);
}

export function spokenWordsOf(texts: string[]): Set<string> {
  return new Set(texts.flatMap(wordsOf).map(normalized));
}

export function topicsOf(
  { title, channel, description }: VideoBrief,
  spoken: ReadonlySet<string>,
): string[] {
  const isSpoken = (word: string): boolean => spoken.has(normalized(word));
  const topics = [title, channel, description]
    .flatMap((text) => text.match(NAME_OR_WORD) ?? [])
    .flatMap((candidate) => {
      const words = wordsOf(candidate);

      if (candidate.includes(" ") && words.every(isSpoken)) return [candidate];

      return words.filter((word) => isTerm(word) && isSpoken(word));
    });

  return [...new Set(topics)].slice(0, MAX_TOPICS);
}

function firstUsesOf(known: KnownLine[]): Map<string, KnownLine> {
  const uses = new Map<string, KnownLine>();

  for (const line of known) {
    if (line.source.length + line.translation.length > MAX_PAIR_LENGTH) continue;

    for (const term of termsOf(line.source)) if (!uses.has(term)) uses.set(term, line);
  }

  return uses;
}

function askedTerms({ asked, topics }: KnownLinesQuery): string[] {
  const subject = new Set(topics.flatMap(termsOf));
  const terms = new Set(asked.flatMap(termsOf));

  return [...terms].sort(
    (first, second) =>
      Number(subject.has(second)) - Number(subject.has(first)) || second.length - first.length,
  );
}

export function knownLinesFor(query: KnownLinesQuery): KnownLine[] {
  const uses = firstUsesOf(query.known);
  const chosen = new Set<KnownLine>();

  for (const term of askedTerms(query)) {
    const line = uses.get(term);

    if (line !== undefined) chosen.add(line);

    if (chosen.size === MAX_KNOWN_LINES) break;
  }

  return query.known.filter((line) => chosen.has(line));
}
