import { Option } from "@lambe/kernel/option";
import {
  columnsOf,
  LINE_COLUMNS,
  MAX_DURATION_MS,
  MIN_DURATION_MS,
  MIN_GAP_MS,
} from "@lambe/translation/domain/caption/caption-limits";
import {
  CLOSED_TERMINAL_MARK,
  SOUND_CAPTION,
} from "@lambe/translation/domain/caption/caption-marks";
import type { TimedText } from "@lambe/translation/domain/caption/caption-track";
import {
  charsPerSecond,
  MAX_CHARS_PER_SECOND,
} from "@lambe/translation/domain/caption/reading-speed";

const MAX_LINES = 2;

export interface SentenceCuts {
  total: number;
  cut: number;
}

export interface CaptionQuality {
  captions: number;
  sentences: Option<SentenceCuts>;
  readingSpeed: { median: number; aboveLimit: number };
  lines: { total: number; max: number; overTwoLines: number; tooWide: number };
  durations: { tooShort: number; tooLong: number };
  shortGaps: number;
  overlaps: number;
}

function wordsOf(text: string): string[] {
  return text.split(/[^\S\u00a0\u202f]+/).filter((word) => word !== "");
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

      if (!CLOSED_TERMINAL_MARK.test(word)) continue;

      punctuated = true;
      close(caption);
    }
  });

  close(lastSpoken);

  return punctuated ? Option.some({ total, cut }) : Option.none();
}

function medianOf(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const low = sorted[Math.floor((sorted.length - 1) / 2)] ?? 0;
  const high = sorted[Math.ceil((sorted.length - 1) / 2)] ?? 0;

  return (low + high) / 2;
}

function overlapsOf(captions: TimedText[]): number {
  return captions.filter((caption, index) =>
    captions.slice(0, index).some((previous) => previous.endMs > caption.startMs),
  ).length;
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
  const lines = ordered.map(({ text }) => text.split("\n"));
  const counts = lines.map((shown) => shown.length);
  const durations = ordered.map(({ startMs, endMs }) => endMs - startMs);

  return {
    captions: ordered.length,
    sentences: sentenceCuts(ordered),
    readingSpeed: {
      median: medianOf(speeds),
      aboveLimit: speeds.filter((speed) => speed > MAX_CHARS_PER_SECOND).length,
    },
    lines: {
      total: lines.flat().length,
      max: Math.max(0, ...counts),
      tooWide: lines.flat().filter((line) => columnsOf(line) > LINE_COLUMNS).length,
      overTwoLines: counts.filter((count) => count > MAX_LINES).length,
    },
    durations: {
      tooShort: durations.filter((duration) => duration < MIN_DURATION_MS).length,
      tooLong: durations.filter((duration) => duration > MAX_DURATION_MS).length,
    },
    shortGaps: gapsUnderMinimum(ordered),
    overlaps: overlapsOf(ordered),
  };
}
