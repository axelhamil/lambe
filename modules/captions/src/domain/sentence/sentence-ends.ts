import type { LanguageRules } from "../layout/language-rules";
import type { CuePart, Piece } from "./caption-words";

export const NUMBER_WITH_DOT = /^\d+\.$/;

const TRAILING_PUNCTUATION = /[,;:.?!…]+$/;

const MIN_TERMINAL_WORDS = 3;

const WORDS_PER_TERMINAL = 40;

export const PAUSE_BREAK_MS = 1000;

function phraseAt(
  words: CuePart[],
  start: number,
  phrase: string,
  normalize: (text: string) => string,
): boolean {
  return phrase.split(" ").every((token, offset) => {
    const word = words[start + offset];

    return word !== undefined && normalize(word.text) === token;
  });
}

function lowercase(text: string): string {
  return text.toLowerCase();
}

function bareWord(text: string): string {
  return text.toLowerCase().replace(TRAILING_PUNCTUATION, "");
}

export function startsBreakWord(words: CuePart[], index: number, rules: LanguageRules): boolean {
  return rules.breakWords.some((phrase) => phraseAt(words, index, phrase, bareWord));
}

function isAbbreviation(words: CuePart[], index: number, rules: LanguageRules): boolean {
  return rules.abbreviations.some((phrase) =>
    phrase
      .split(" ")
      .some((_, offset) => index >= offset && phraseAt(words, index - offset, phrase, lowercase)),
  );
}

export function endsSentence(
  words: CuePart[],
  index: number,
  rules: LanguageRules,
  mark: RegExp,
): boolean {
  const text = words[index]?.text ?? "";

  if (!mark.test(text)) return false;

  return !NUMBER_WITH_DOT.test(text) && !isAbbreviation(words, index, rules);
}

export function isPunctuated(pieces: Piece[], mark: RegExp): boolean {
  const words = pieces.flatMap((piece) => piece.words);
  const terminals = words.filter((word) => mark.test(word.text)).length;

  return terminals >= MIN_TERMINAL_WORDS && terminals * WORDS_PER_TERMINAL >= words.length;
}
