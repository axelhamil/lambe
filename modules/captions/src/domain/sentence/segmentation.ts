import { CLOSED_TERMINAL_MARK, SOUND_CAPTION } from "../layout/caption-marks";
import { slotsOf } from "../layout/caption-slots";
import { type LanguageRules, rulesFor } from "../layout/language-rules";
import { type CaptionSentence, sentenceId } from "./caption-sentence";
import type { CaptionTrack, TimedText } from "./caption-track";
import type { VideoId } from "./value-objects/video-id.vo";

const SPEAKER_MARK = ">>";

const SPEAKER_DASH = /^-(?![-\d])/;

const TERMINAL_MARK = /[.?!…]$/;

const NUMBER_WITH_DOT = /^\d+\.$/;

const TRAILING_PUNCTUATION = /[,;:.?!…]+$/;

const MIN_TERMINAL_WORDS = 3;

const WORDS_PER_TERMINAL = 40;

const PAUSE_BREAK_MS = 1000;

const BREAK_WORD_AFTER_MS = 300;

const MAX_WORDS = 20;

const MAX_CUED_WORDS = 40;

const MIN_SPLIT_SIDE = 4;

const FRAGMENT_WORDS = 3;

const FRAGMENT_JOIN_GAP_MS = 1500;

const MIN_DURATION_MS = 1000;

const SOUND_CUE = /^\[[^\]]*\]$/;

interface CuePart extends TimedText {
  cue: number;
}

type Utterance = Omit<CaptionSentence, "slot">;

interface Piece {
  words: CuePart[];
  sound: boolean;
}

interface SplitCandidate {
  index: number;
  gap: number;
  breakWord: boolean;
  distance: number;
}

type JoinRule = (left: Piece, right: Piece) => boolean;

type BreakRule = (words: CuePart[], index: number, sentence: CuePart[]) => boolean;

function startOf(words: CuePart[]): number {
  return words[0]?.startMs ?? 0;
}

function endOf(words: CuePart[]): number {
  return words.at(-1)?.endMs ?? 0;
}

function textOf(words: CuePart[]): string {
  return words.map((word) => word.text).join(" ");
}

function gapBetween(left: CuePart[], right: CuePart[]): number {
  return startOf(right) - endOf(left);
}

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

function startsBreakWord(words: CuePart[], index: number, rules: LanguageRules): boolean {
  return rules.breakWords.some((phrase) => phraseAt(words, index, phrase, bareWord));
}

function isAbbreviation(words: CuePart[], index: number, rules: LanguageRules): boolean {
  return rules.abbreviations.some((phrase) =>
    phrase
      .split(" ")
      .some((_, offset) => index >= offset && phraseAt(words, index - offset, phrase, lowercase)),
  );
}

function endsSentence(
  words: CuePart[],
  index: number,
  rules: LanguageRules,
  mark: RegExp,
): boolean {
  const text = words[index]?.text ?? "";

  if (!mark.test(text)) return false;

  return !NUMBER_WITH_DOT.test(text) && !isAbbreviation(words, index, rules);
}

function wordsOf(unit: TimedText, cue: number): CuePart[] {
  const texts = unit.text.split(/\s+/).filter((text) => text !== "");
  const total = texts.reduce((sum, text) => sum + text.length, 0);
  const duration = unit.endMs - unit.startMs;
  const at = (chars: number): number => unit.startMs + Math.round((duration * chars) / total);
  let consumed = 0;

  return texts.map((text) => {
    const startMs = at(consumed);

    consumed += text.length;

    return { cue, text, startMs, endMs: at(consumed) };
  });
}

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

function isPunctuated(pieces: Piece[], mark: RegExp): boolean {
  const words = pieces.flatMap((piece) => piece.words);
  const terminals = words.filter((word) => mark.test(word.text)).length;

  return terminals >= MIN_TERMINAL_WORDS && terminals * WORDS_PER_TERMINAL >= words.length;
}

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

function splitPieces(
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

function canJoin(left: Piece, right: Piece): boolean {
  if (left.sound || right.sound) return false;

  if (left.words.length + right.words.length > MAX_WORDS) return false;

  return gapBetween(left.words, right.words) <= FRAGMENT_JOIN_GAP_MS;
}

function joined(left: Piece, right: Piece): Piece {
  return { words: [...left.words, ...right.words], sound: false };
}

function joinFragments(pieces: Piece[], joins: JoinRule): Piece[] {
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

function cuedSentences(track: CaptionTrack): Utterance[] {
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

function utterancesOf(track: CaptionTrack): Utterance[] {
  if (!track.generated) return cuedSentences(track);

  const rules = rulesFor(track.language);
  const pieces = markedPieces(track.units.flatMap(wordsOf));
  const breakRule = isPunctuated(pieces, TERMINAL_MARK) ? terminalRule(rules) : pauseRule(rules);

  return timedSentences(
    track.videoId,
    joinFragments(splitPieces(pieces, breakRule, rules, MAX_WORDS), canJoin),
  );
}

export function segmentSentences(track: CaptionTrack): CaptionSentence[] {
  const utterances = utterancesOf(track);
  const slots = slotsOf(utterances);

  return utterances.map((utterance, index) => ({
    ...utterance,
    slot: slots[index] ?? { startMs: utterance.startMs, endMs: utterance.endMs },
  }));
}
