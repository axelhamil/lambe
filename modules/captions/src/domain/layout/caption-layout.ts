import type { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { CaptionLine } from "../playback/caption-timeline";
import type { CaptionSentence } from "../sentence/caption-sentence";
import type { TimeSpan } from "../sentence/caption-track";
import { breaksOf, type TextBreak } from "./caption-breaks";
import { lineColumnsFor, MAX_DURATION_MS, MIN_DURATION_MS, MIN_GAP_MS } from "./caption-limits";
import { typeset } from "./caption-typography";
import { rulesFor } from "./language-rules";

export type TranslatedLines = Option<CaptionLine[]>;

interface Frame {
  maxColumns: number;
  msPerColumn: number;
}

interface Wrapping {
  lineBreaks: TextBreak[];
  cost: number;
}

interface Caption {
  from: TextBreak;
  to: TextBreak;
  lineBreaks: TextBreak[];
}

interface Path {
  cost: number;
  captions: Caption[];
}

const CAPTION_COST = 6;

const FILL_COST = 4;

const IMBALANCE_COST = 10;

const LINE_BREAK_WEIGHT = 0.5;

const CAPTION_BREAK_WEIGHT = 2;

const TOO_SHORT_COST = 25;

const COST_PER_LATE_SECOND = 4;

const UNSPACED_CUT =
  /(?<=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\u3000-\u303f\uff01-\uff60])\n(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\u3000-\u303f\uff01-\uff60])/gu;

function columnsBetween(from: TextBreak, to: TextBreak): number {
  return to.endColumn - from.startColumn;
}

function wrap(
  from: TextBreak,
  inside: TextBreak[],
  to: TextBreak,
  maxColumns: number,
): Wrapping | undefined {
  if (columnsBetween(from, to) <= maxColumns) return { lineBreaks: [], cost: 0 };

  let best: Wrapping | undefined;

  for (const middle of inside) {
    const top = columnsBetween(from, middle);
    const bottom = columnsBetween(middle, to);

    if (Math.max(top, bottom) > maxColumns) continue;

    const imbalance = ((top - bottom) / maxColumns) ** 2;
    const cost = middle.cost * LINE_BREAK_WEIGHT + imbalance * IMBALANCE_COST;

    if (best === undefined || cost < best.cost) best = { lineBreaks: [middle], cost };
  }

  return best;
}

function durationCost(durationMs: number): number {
  if (durationMs < MIN_DURATION_MS) return (1 - durationMs / MIN_DURATION_MS) * TOO_SHORT_COST;

  return (Math.max(0, durationMs - MAX_DURATION_MS) / 1000) * COST_PER_LATE_SECOND;
}

function captionCost(from: TextBreak, to: TextBreak, { maxColumns, msPerColumn }: Frame): number {
  const columns = columnsBetween(from, to);
  const fill = (columns / (2 * maxColumns)) ** 2;

  const cost = CAPTION_COST + fill * FILL_COST + durationCost(columns * msPerColumn);

  return cost + to.cost * CAPTION_BREAK_WEIGHT;
}

function bestPath(breaks: TextBreak[], paths: Path[], frame: Frame): Path {
  const to = breaks[paths.length];
  let best: Path = { cost: Number.POSITIVE_INFINITY, captions: [] };

  for (let start = paths.length - 1; start >= 0; start -= 1) {
    const from = breaks[start];
    const path = paths[start];

    if (from === undefined || to === undefined || path === undefined) break;

    if (columnsBetween(from, to) > 2 * frame.maxColumns) break;

    const wrapping = wrap(from, breaks.slice(start + 1, paths.length), to, frame.maxColumns);

    if (wrapping === undefined) continue;

    const cost = path.cost + wrapping.cost + captionCost(from, to, frame);

    if (cost < best.cost)
      best = {
        cost,
        captions: [...path.captions, { from, to, lineBreaks: wrapping.lineBreaks }],
      };
  }

  return best;
}

function captionsOf(breaks: TextBreak[], frame: Frame): Caption[] {
  const paths: Path[] = [{ cost: 0, captions: [] }];

  while (paths.length < breaks.length) paths.push(bestPath(breaks, paths, frame));

  return paths.at(-1)?.captions ?? [];
}

function textOf(text: string, { from, to, lineBreaks }: Caption): string {
  const starts = [from, ...lineBreaks];

  return starts
    .map((start, line) => text.slice(start.index, (starts[line + 1] ?? to).index).trim())
    .join("\n");
}

function startsOf(captions: Caption[], slot: TimeSpan, msPerColumn: number): number[] {
  const shortest = Math.min(MIN_DURATION_MS, (slot.endMs - slot.startMs) / captions.length);
  const starts: number[] = [];

  captions.forEach(({ from }, index) => {
    const spoken = slot.startMs + from.startColumn * msPerColumn;
    const earliest = (starts.at(-1) ?? slot.startMs - shortest) + shortest;
    const latest = slot.endMs - (captions.length - index) * shortest;

    starts.push(Math.round(Math.min(Math.max(spoken, earliest), latest)));
  });

  return starts;
}

function boundedSpan(startMs: number, endMs: number): TimeSpan {
  if (endMs - startMs <= MAX_DURATION_MS) return { startMs, endMs };

  return { startMs, endMs: Math.min(startMs + MAX_DURATION_MS, endMs - MIN_GAP_MS) };
}

function spread(
  sentence: CaptionSentence,
  text: string,
  language: LanguageCode,
  translated: boolean,
): CaptionLine[] {
  const maxColumns = lineColumnsFor(language);
  const breaks = breaksOf(text, rulesFor(language), maxColumns);
  const { slot } = sentence;
  const msPerColumn = (slot.endMs - slot.startMs) / Math.max(1, breaks.at(-1)?.startColumn ?? 0);
  const captions = captionsOf(breaks, { maxColumns, msPerColumn });
  const starts = startsOf(captions, slot, msPerColumn);

  return captions.map((caption, index) => ({
    ...boundedSpan(starts[index] ?? slot.startMs, starts[index + 1] ?? slot.endMs),
    original: sentence.text,
    text: textOf(text, caption),
    translated,
    pending: !translated,
  }));
}

export function spreadTranslation(
  sentence: CaptionSentence,
  translation: string,
  target: LanguageCode,
): CaptionLine[] {
  return spread(sentence, typeset(translation, target), target, true);
}

export function spreadOriginal(sentence: CaptionSentence, source: LanguageCode): CaptionLine[] {
  return spread(sentence, sentence.text, source, false);
}

export function textOfLines(lines: CaptionLine[]): string {
  return lines
    .map(({ text }) => text)
    .join("\n")
    .replace(UNSPACED_CUT, "")
    .replaceAll("\n", " ");
}

export function captionLines(
  originals: CaptionLine[][],
  translations: ReadonlyMap<number, TranslatedLines>,
): CaptionLine[] {
  return originals.flatMap((lines, index) => {
    const settled = translations.get(index);

    if (settled === undefined) return lines;

    return settled.unwrapOr(lines.map((line) => ({ ...line, pending: false })));
  });
}
