import { type LanguageRules, rulesFor } from "../layout/language-rules";
import { sentenceId, type Utterance } from "./caption-sentence";
import type { CaptionTrack } from "./caption-track";
import {
  type CuePart,
  endOf,
  gapBetween,
  type Piece,
  SPEAKER_MARK,
  startOf,
  textOf,
  wordsOf,
} from "./caption-words";
import { endsSentence, isPunctuated, PAUSE_BREAK_MS, startsBreakWord } from "./sentence-ends";
import { type BreakRule, joinFragments, splitPieces } from "./sentence-pieces";
import type { VideoId } from "./value-objects/video-id.vo";

const TERMINAL_MARK = /[.?!…]$/;

const BREAK_WORD_AFTER_MS = 300;

const MAX_WORDS = 20;

const FRAGMENT_JOIN_GAP_MS = 1500;

const MIN_DURATION_MS = 1000;

function markedPieces(units: CuePart[]): Piece[] {
  const pieces: Piece[] = [];
  let speech: CuePart[] = [];
  let sound: CuePart[] = [];

  const close = () => {
    if (speech.length > 0) pieces.push({ words: speech, sound: false });

    if (sound.length > 0) pieces.push({ words: sound, sound: true });

    speech = [];
    sound = [];
  };

  for (const unit of units) {
    const text = unit.text.trim();

    if (text === "") continue;

    if (text === SPEAKER_MARK) {
      close();
      continue;
    }

    const word = { ...unit, text };

    if (sound.length === 0 && !text.startsWith("[")) {
      speech.push(word);
      continue;
    }

    if (sound.length === 0) close();

    sound.push(word);

    if (text.endsWith("]")) close();
  }

  close();

  return pieces;
}

function terminalRule(rules: LanguageRules): BreakRule {
  return (words, index) => endsSentence(words, index - 1, rules, TERMINAL_MARK);
}

function pauseRule(rules: LanguageRules): BreakRule {
  return (words, index, sentence) => {
    const start = words[index]?.startMs ?? 0;

    if (start - endOf(sentence) > PAUSE_BREAK_MS) return true;

    return start - startOf(sentence) >= BREAK_WORD_AFTER_MS && startsBreakWord(words, index, rules);
  };
}

function canJoin(left: Piece, right: Piece): boolean {
  if (left.sound || right.sound) return false;

  if (left.words.length + right.words.length > MAX_WORDS) return false;

  return gapBetween(left.words, right.words) <= FRAGMENT_JOIN_GAP_MS;
}

function timedSentences(videoId: VideoId, pieces: Piece[]): Utterance[] {
  return pieces.map(({ words, sound }, index) => {
    const startMs = startOf(words);
    const following = pieces[index + 1]?.words;
    const nextStart = following === undefined ? Number.POSITIVE_INFINITY : startOf(following);
    const text = textOf(words);
    const capped = Math.min(endOf(words), nextStart);
    const endMs = Math.max(startMs, capped, Math.min(startMs + MIN_DURATION_MS, nextStart));

    return { id: sentenceId(videoId, index), index, startMs, endMs, text, sound };
  });
}

export function spokenSentences(track: CaptionTrack): Utterance[] {
  const rules = rulesFor(track.language);
  const pieces = markedPieces(track.units.flatMap(wordsOf));
  const breakRule = isPunctuated(pieces, TERMINAL_MARK) ? terminalRule(rules) : pauseRule(rules);

  return timedSentences(
    track.videoId,
    joinFragments(splitPieces(pieces, breakRule, rules, MAX_WORDS), canJoin),
  );
}
