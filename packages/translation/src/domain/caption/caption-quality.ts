import { Option } from "@lambe/kernel/option";
import type { TimedText } from "./caption-track";

export interface SentenceCuts {
  total: number;
  cut: number;
}

export interface CaptionQuality {
  captions: number;
  sentences: Option<SentenceCuts>;
  readingSpeed: { median: number; aboveLimit: number };
  wrapping: { total: number; max: number; overTwoLines: number };
  durations: { tooShort: number; tooLong: number };
  shortGaps: number;
}

const MAX_CHARS_PER_SECOND = 17;

const LINE_LENGTH = 42;

const MAX_LINES = 2;

const MIN_DURATION_MS = (5 / 6) * 1000;

const MAX_DURATION_MS = 7000;

const MIN_GAP_MS = 500;

const TERMINAL_MARK = /[.?!…]["'”’»)\]]*$/;

const SOUND_CAPTION = /^(\[[^\]]*\]|\([^)]*\))$/;

function wordsOf(text: string): string[] {
  return text.split(/\s+/).filter((word) => word !== "");
}

function sentenceCuts(captions: TimedText[]): Option<SentenceCuts> {
  let total = 0;
  let cut = 0;
  let openedAt: number | undefined;
  let lastSpoken = 0;
  let punctuated = false;

  const close = (caption: number): void => {
    if (openedAt === undefined) return;

    total += 1;

    if (caption > openedAt) cut += 1;

    openedAt = undefined;
  };

  captions.forEach(({ text }, caption) => {
    if (SOUND_CAPTION.test(text.trim())) return;

    lastSpoken = caption;

    for (const word of wordsOf(text)) {
      openedAt ??= caption;

      if (!TERMINAL_MARK.test(word)) continue;

      punctuated = true;
      close(caption);
    }
  });

  close(lastSpoken);

  return punctuated ? Option.some({ total, cut }) : Option.none();
}

function charsPerSecond({ text, startMs, endMs }: TimedText): number {
  return (wordsOf(text).join(" ").length * 1000) / (endMs - startMs);
}

function medianOf(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const low = sorted[Math.floor((sorted.length - 1) / 2)] ?? 0;
  const high = sorted[Math.ceil((sorted.length - 1) / 2)] ?? 0;

  return (low + high) / 2;
}

function linesNeeded(text: string): number {
  let lines = 0;
  let width = 0;

  for (const word of wordsOf(text)) {
    if (lines > 0 && width + 1 + word.length <= LINE_LENGTH) {
      width += 1 + word.length;
      continue;
    }

    lines += 1;
    width = word.length;
  }

  return lines;
}

function gapsUnderMinimum(captions: TimedText[]): number {
  return captions.filter((caption, index) => {
    const previous = captions[index - 1];

    if (previous === undefined) return false;

    const gap = caption.startMs - previous.endMs;

    return gap > 0 && gap < MIN_GAP_MS;
  }).length;
}

export function measureCaptions(captions: TimedText[]): CaptionQuality {
  const ordered = captions.toSorted((a, b) => a.startMs - b.startMs);
  const speeds = ordered.map(charsPerSecond);
  const lines = ordered.map(({ text }) => linesNeeded(text));
  const durations = ordered.map(({ startMs, endMs }) => endMs - startMs);

  return {
    captions: ordered.length,
    sentences: sentenceCuts(ordered),
    readingSpeed: {
      median: medianOf(speeds),
      aboveLimit: speeds.filter((speed) => speed > MAX_CHARS_PER_SECOND).length,
    },
    wrapping: {
      total: lines.reduce((sum, count) => sum + count, 0),
      max: Math.max(0, ...lines),
      overTwoLines: lines.filter((count) => count > MAX_LINES).length,
    },
    durations: {
      tooShort: durations.filter((duration) => duration < MIN_DURATION_MS).length,
      tooLong: durations.filter((duration) => duration > MAX_DURATION_MS).length,
    },
    shortGaps: gapsUnderMinimum(ordered),
  };
}
