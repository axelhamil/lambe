import type { TimedText } from "./caption-track";

export const SPEAKER_MARK = ">>";

export interface CuePart extends TimedText {
  cue: number;
}

export interface Piece {
  words: CuePart[];
  sound: boolean;
}

export function startOf(words: CuePart[]): number {
  return words[0]?.startMs ?? 0;
}

export function endOf(words: CuePart[]): number {
  return words.at(-1)?.endMs ?? 0;
}

export function textOf(words: CuePart[]): string {
  return words.map((word) => word.text).join(" ");
}

export function gapBetween(left: CuePart[], right: CuePart[]): number {
  return startOf(right) - endOf(left);
}

export function wordsOf(unit: TimedText, cue: number): CuePart[] {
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
