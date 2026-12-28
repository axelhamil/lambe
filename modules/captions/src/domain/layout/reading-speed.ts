import type { TimedText, TimeSpan } from "../sentence/caption-track";

export const MAX_CHARS_PER_SECOND = 17;

export function shownLength(text: string): number {
  return text.replace(/[^\S\u00a0\u202f]+/g, " ").trim().length;
}

export function charsPerSecond({ text, startMs, endMs }: TimedText): number {
  return (shownLength(text) * 1000) / (endMs - startMs);
}

export function isTooFast(captions: TimedText[]): boolean {
  return captions.some((caption) => charsPerSecond(caption) > MAX_CHARS_PER_SECOND);
}

export function readableLength({ startMs, endMs }: TimeSpan): number {
  return Math.max(1, Math.floor(((endMs - startMs) * MAX_CHARS_PER_SECOND) / 1000));
}
