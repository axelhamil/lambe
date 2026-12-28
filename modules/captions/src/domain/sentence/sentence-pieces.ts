import type { LanguageRules } from "../layout/language-rules";
import { type CuePart, gapBetween, type Piece } from "./caption-words";
import { startsBreakWord } from "./sentence-ends";

const MIN_SPLIT_SIDE = 4;

const FRAGMENT_WORDS = 3;

interface SplitCandidate {
  index: number;
  gap: number;
  breakWord: boolean;
  distance: number;
}

type JoinRule = (left: Piece, right: Piece) => boolean;

export type BreakRule = (words: CuePart[], index: number, sentence: CuePart[]) => boolean;

function splitBefore(words: CuePart[], breaks: BreakRule): CuePart[][] {
  const sentences: CuePart[][] = [];
  let current: CuePart[] = [];

  words.forEach((word, index) => {
    if (current.length > 0 && breaks(words, index, current)) {
      sentences.push(current);
      current = [];
    }

    current.push(word);
  });

  if (current.length > 0) sentences.push(current);

  return sentences;
}

function betterSplit(best: SplitCandidate, candidate: SplitCandidate): SplitCandidate {
  if (candidate.gap !== best.gap) return candidate.gap > best.gap ? candidate : best;

  if (candidate.breakWord !== best.breakWord) return candidate.breakWord ? candidate : best;

  return candidate.distance < best.distance ? candidate : best;
}

function splitPoint(words: CuePart[], rules: LanguageRules): number {
  const candidates: SplitCandidate[] = [];

  for (let index = MIN_SPLIT_SIDE; index <= words.length - MIN_SPLIT_SIDE; index += 1) {
    candidates.push({
      index,
      gap: gapBetween(words.slice(index - 1, index), words.slice(index, index + 1)),
      breakWord: startsBreakWord(words, index, rules),
      distance: Math.abs(index - words.length / 2),
    });
  }

  const [first, ...rest] = candidates;

  if (first === undefined) return Math.floor(words.length / 2);

  return rest.reduce(betterSplit, first).index;
}

function capLength(words: CuePart[], rules: LanguageRules, maxWords: number): CuePart[][] {
  if (words.length <= maxWords) return [words];

  const index = splitPoint(words, rules);

  return [
    ...capLength(words.slice(0, index), rules, maxWords),
    ...capLength(words.slice(index), rules, maxWords),
  ];
}

export function splitPieces(
  pieces: Piece[],
  breaks: BreakRule,
  rules: LanguageRules,
  maxWords: number,
): Piece[] {
  return pieces
    .flatMap(({ words, sound }) =>
      (sound ? [words] : splitBefore(words, breaks)).map((sentence) => ({
        words: sentence,
        sound,
      })),
    )
    .flatMap(({ words, sound }) =>
      capLength(words, rules, maxWords).map((sentence) => ({ words: sentence, sound })),
    );
}

function isFragment(piece: Piece): boolean {
  return !piece.sound && piece.words.length <= FRAGMENT_WORDS;
}

function joined(left: Piece, right: Piece): Piece {
  return { words: [...left.words, ...right.words], sound: false };
}

export function joinFragments(pieces: Piece[], joins: JoinRule): Piece[] {
  const queue = [...pieces];
  const result: Piece[] = [];

  queue.forEach((piece, index) => {
    const previous = result.at(-1);
    const next = queue[index + 1];

    if (!isFragment(piece)) {
      result.push(piece);
      return;
    }

    if (previous !== undefined && joins(previous, piece)) {
      result[result.length - 1] = joined(previous, piece);
      return;
    }

    if (next !== undefined && joins(piece, next)) {
      queue[index + 1] = joined(piece, next);
      return;
    }

    result.push(piece);
  });

  return result;
}
