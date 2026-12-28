import { columnsOf } from "./caption-limits";
import type { LanguageRules } from "./language-rules";

export interface TextBreak {
  index: number;
  startColumn: number;
  endColumn: number;
  cost: number;
}

const SENTENCE_END_COST = 0;

const PAUSE_COST = 1;

const PHRASE_COST = 3;

const WORD_COST = 6;

const BOUND_COST = 20;

const INSIDE_WORD_COST = 100;

const SHORT_WORD_LENGTH = 3;

const wordSegmenter = new Intl.Segmenter(undefined, { granularity: "word" });

const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

const UNSPACED_SCRIPT =
  /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

const JAPANESE_PARTICLE = /^\p{Script=Hiragana}{1,2}$/u;

const BREAKING_SPACE = /[^\S\u00a0\u202f]$/;

const CLOSING_MARK = /^[\s?!:;,.…»”’)\]}%€]/;

const OPENING_MARK = /([\p{Ps}\p{Pi}]|(^|\s)-)\s*$/u;

const SENTENCE_MARK = /[.?!…。？！]["'”’»)\]」』\s]*$/;

const PAUSE_MARK = /[,;:、，；：]["'”’»)\]」』\s]*$/;

const FIRST_WORD = /^[^\p{L}\p{N}]*([\p{L}\p{N}]+'?)/u;

const LAST_WORD = /([\p{L}\p{N}]+)\s*$/u;

function wordCuts(text: string): number[] {
  return Array.from(wordSegmenter.segment(text))
    .filter(({ segment, index, isWordLike }) => {
      const before = text.slice(0, index);

      if (before === "" || CLOSING_MARK.test(segment) || OPENING_MARK.test(before)) return false;

      return BREAKING_SPACE.test(before) || (isWordLike === true && UNSPACED_SCRIPT.test(segment));
    })
    .map(({ index }) => index);
}

function plainWord(text: string, pattern: RegExp): string {
  return pattern.exec(text.replaceAll("’", "'"))?.[1]?.toLowerCase() ?? "";
}

function bindsToNext(token: string, rules: LanguageRules): boolean {
  if (rules.abbreviations.includes(token.trim().toLowerCase())) return true;

  const word = plainWord(token, LAST_WORD);

  if (rules.boundWords.length > 0) return rules.boundWords.includes(word);

  return word !== "" && word.length <= SHORT_WORD_LENGTH && !UNSPACED_SCRIPT.test(word);
}

function costBetween(before: string, after: string, rules: LanguageRules): number {
  if (/\d\s*$/.test(before) && /^\d/.test(after)) return BOUND_COST;

  if (bindsToNext(before, rules) || JAPANESE_PARTICLE.test(after)) return BOUND_COST;

  if (SENTENCE_MARK.test(before)) return SENTENCE_END_COST;

  if (PAUSE_MARK.test(before)) return PAUSE_COST;

  return rules.phraseWords.includes(plainWord(after, FIRST_WORD)) ? PHRASE_COST : WORD_COST;
}

function piecesOf(token: string, maxColumns: number): string[] {
  if (columnsOf(token.trimEnd()) <= maxColumns) return [token];

  const pieces: string[] = [];
  let piece = "";

  for (const { segment } of graphemeSegmenter.segment(token)) {
    if (columnsOf(piece + segment) > maxColumns) {
      pieces.push(piece);
      piece = "";
    }

    piece += segment;
  }

  return [...pieces, piece];
}

export function breaksOf(text: string, rules: LanguageRules, maxColumns: number): TextBreak[] {
  const cuts = [0, ...wordCuts(text)];
  const tokens = cuts.map((cut, position) => text.slice(cut, cuts[position + 1]));
  const breaks: TextBreak[] = [{ index: 0, startColumn: 0, endColumn: 0, cost: 0 }];
  let index = 0;
  let column = 0;

  tokens.forEach((token, position) => {
    const next = tokens[position + 1];
    const tokenEnd = index + token.length;

    for (const piece of piecesOf(token, maxColumns)) {
      const endColumn = column + columnsOf(piece.trimEnd());

      index += piece.length;
      column += columnsOf(piece);
      breaks.push({ index, startColumn: column, endColumn, cost: INSIDE_WORD_COST });
    }

    const last = breaks.at(-1);

    if (last?.index === tokenEnd)
      last.cost = next === undefined ? 0 : costBetween(token, next, rules);
  });

  return breaks;
}
