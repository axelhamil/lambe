import type { Option } from "@lambe/kernel/option";
import type { CaptionSentence, CuePart } from "./caption-sentence";
import type { CaptionLine } from "./caption-timeline";
import type { TimedText } from "./caption-track";

interface CutTarget {
  position: number;
  reach: number;
}

export type TranslatedLines = Option<CaptionLine[]>;

const wordSegmenter = new Intl.Segmenter(undefined, { granularity: "word" });

const UNSPACED_SCRIPT =
  /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

const BREAKING_SPACE = /[^\S\u00a0\u202f]$/;

const CLOSING_MARK = /^[\s?!:;,.…»”’)\]}%€]/;

const OPENING_MARK = /([\p{Ps}\p{Pi}]|(^|\s)-)\s*$/u;

const PAUSE_MARK = /[,;:.?!…、。，；：？！]["'”’»)\]」』]*\s*$/;

const PAUSE_REACH = 1 / 3;

function cutsOf(text: string): number[] {
  return Array.from(wordSegmenter.segment(text))
    .filter(({ segment, index, isWordLike }) => {
      const before = text.slice(0, index);

      if (before === "" || CLOSING_MARK.test(segment) || OPENING_MARK.test(before)) return false;

      return BREAKING_SPACE.test(before) || (isWordLike === true && UNSPACED_SCRIPT.test(segment));
    })
    .map(({ index }) => index);
}

function targetsOf(text: string, cues: TimedText[]): CutTarget[] {
  const sourceLength = cues.reduce((sum, cue) => sum + cue.text.length, 0);
  const shares = cues.map((cue) => (cue.text.length * text.length) / sourceLength);
  let position = 0;

  return shares.slice(0, -1).map((share, index) => {
    position += share;

    return { position, reach: Math.min(share, shares[index + 1] ?? share) * PAUSE_REACH };
  });
}

function nearest(cuts: number[], position: number): number | undefined {
  return cuts.toSorted((a, b) => Math.abs(a - position) - Math.abs(b - position))[0];
}

function bestCut(text: string, cuts: number[], { position, reach }: CutTarget): number | undefined {
  const pauses = cuts.filter(
    (cut) => Math.abs(cut - position) <= reach && PAUSE_MARK.test(text.slice(0, cut)),
  );

  return nearest(pauses, position) ?? nearest(cuts, position);
}

function chosenCuts(text: string, cues: TimedText[]): number[] {
  const cuts = cutsOf(text);
  const chosen: number[] = [];

  for (const target of targetsOf(text, cues)) {
    const previous = chosen.at(-1) ?? 0;
    const cut = bestCut(
      text,
      cuts.filter((candidate) => candidate > previous),
      target,
    );

    if (cut !== undefined) chosen.push(cut);
  }

  return chosen;
}

function merged(cues: TimedText[]): TimedText {
  return {
    text: cues.map((cue) => cue.text).join(" "),
    startMs: cues[0]?.startMs ?? 0,
    endMs: Math.max(...cues.map((cue) => cue.endMs)),
  };
}

export function spreadTranslation(sentence: CaptionSentence, translation: string): CaptionLine[] {
  const starts = [0, ...chosenCuts(translation, sentence.cues)];

  return starts.map((start, index) => {
    const next = starts[index + 1];
    const cues = sentence.cues.slice(index, next === undefined ? undefined : index + 1);
    const { text: original, startMs, endMs } = merged(cues);

    return {
      startMs,
      endMs,
      original,
      text: translation.slice(start, next).trim(),
      translated: true,
    };
  });
}

function originalLine({ text, startMs, endMs }: TimedText): CaptionLine {
  return { startMs, endMs, original: text, text, translated: false };
}

export function captionLines(
  sentences: CaptionSentence[],
  translations: ReadonlyMap<number, TranslatedLines>,
): CaptionLine[] {
  const lines: CaptionLine[] = [];
  const lineOfCue = new Map<number, number>();

  const showOriginal = (part: CuePart): void => {
    const position = lineOfCue.get(part.cue) ?? lines.length;
    const opened = lines[position];

    if (opened !== undefined && opened.endMs === part.startMs) {
      lines[position] = originalLine(merged([opened, part]));

      return;
    }

    lineOfCue.set(part.cue, lines.length);
    lines.push(originalLine(part));
  };

  for (const sentence of sentences) {
    const translation = translations.get(sentence.index);

    if (translation?.isSome()) lines.push(...translation.unwrap());
    else sentence.cues.forEach(showOriginal);
  }

  return lines;
}
