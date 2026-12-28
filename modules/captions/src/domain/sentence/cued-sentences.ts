import { CLOSED_TERMINAL_MARK, SOUND_CAPTION } from "../layout/caption-marks";
import { type LanguageRules, rulesFor } from "../layout/language-rules";
import { sentenceId, type Utterance } from "./caption-sentence";
import type { CaptionTrack, TimedText } from "./caption-track";
import {
  type CuePart,
  gapBetween,
  type Piece,
  SPEAKER_MARK,
  startOf,
  textOf,
  wordsOf,
} from "./caption-words";
import { endsSentence, isPunctuated, NUMBER_WITH_DOT, PAUSE_BREAK_MS } from "./sentence-ends";
import { type BreakRule, joinFragments, splitPieces } from "./sentence-pieces";

const SPEAKER_DASH = /^-(?![-\d])/;

const MAX_CUED_WORDS = 40;

const SOUND_CUE = /^\[[^\]]*\]$/;

function sharesCue(left: Piece, right: Piece): boolean {
  if (left.words.length + right.words.length > MAX_CUED_WORDS) return false;

  return left.words.at(-1)?.cue === right.words[0]?.cue;
}

function cuePieces(units: TimedText[]): Piece[] {
  const pieces: Piece[] = [];
  let speech: CuePart[] = [];

  units.forEach((unit, cue) => {
    const text = unit.text.trim();
    const words = wordsOf(unit, cue);

    if (!SOUND_CAPTION.test(text)) {
      speech.push(...words);
      return;
    }

    pieces.push({ words: speech, sound: false }, { words, sound: SOUND_CUE.test(text) });
    speech = [];
  });

  return [...pieces, { words: speech, sound: false }];
}

function endsCuedSentence(words: CuePart[], index: number, rules: LanguageRules): boolean {
  const closesCue = words[index]?.cue !== words[index + 1]?.cue;

  if (closesCue && NUMBER_WITH_DOT.test(words[index]?.text ?? "")) return true;

  return endsSentence(words, index, rules, CLOSED_TERMINAL_MARK);
}

function cueRule(words: CuePart[], index: number): boolean {
  return words[index]?.cue !== words[index - 1]?.cue;
}

function cuedSentenceRule(rules: LanguageRules): BreakRule {
  return (words, index) => {
    const text = words[index]?.text ?? "";

    if (text.startsWith(SPEAKER_MARK) || endsCuedSentence(words, index - 1, rules)) return true;

    if (!cueRule(words, index)) return false;

    const gap = gapBetween(words.slice(index - 1, index), words.slice(index, index + 1));

    return SPEAKER_DASH.test(text) || Math.abs(gap) > PAUSE_BREAK_MS;
  };
}

export function cuedSentences(track: CaptionTrack): Utterance[] {
  const rules = rulesFor(track.language);
  const pieces = cuePieces(track.units);
  const sentences = isPunctuated(pieces, CLOSED_TERMINAL_MARK)
    ? joinFragments(splitPieces(pieces, cuedSentenceRule(rules), rules, MAX_CUED_WORDS), sharesCue)
    : splitPieces(pieces, cueRule, rules, Number.POSITIVE_INFINITY);

  return sentences
    .toSorted((left, right) => startOf(left.words) - startOf(right.words))
    .map(({ words, sound }, index) => ({
      id: sentenceId(track.videoId, index),
      index,
      startMs: startOf(words),
      endMs: Math.max(...words.map((word) => word.endMs)),
      text: textOf(words),
      sound,
    }));
}
