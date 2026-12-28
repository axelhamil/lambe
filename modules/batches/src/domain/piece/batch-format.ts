import { Option } from "@lambe/kernel/option";
import type { Shortening } from "@lambe/translation/domain/contract/segment";

export interface BatchSegment {
  n: number;
  markup: string;
  shortening?: Shortening;
}

export interface WrittenLine {
  n: number;
  text: string;
  isWhole: boolean;
}

interface NumberedLines {
  texts: Map<number, string>;
  numbers: number[];
  last: number | undefined;
}

const NUMBERED_LINE = /^[ \t`]*\[(\d+)\][ \t]?(.*)$/;

const COPIED_PLACEHOLDER = /^[ \t`]*\[N\][ \t]*/;

const ORDINAL = /^(\d+)[.)][ \t]+/;

const STARTED_NUMBER = /\n[ \t`]*(?:\[\d*)?$/;

const CLOSING_LINE = /^[ \t]*(`{3}.*)?$/;

export function encodeBatch(segments: BatchSegment[]): string {
  return segments.map(({ n, markup }) => `[${n}] ${markup}`).join("\n");
}

function numberedLines(response: string): NumberedLines {
  const texts = new Map<number, string>();
  const spoiled = new Set<number>();
  const numbers: number[] = [];
  let current: number | undefined;
  let last: number | undefined;

  for (const line of response.split("\n")) {
    const numbered = NUMBERED_LINE.exec(line);

    if (numbered === null) {
      if (current !== undefined && !CLOSING_LINE.test(line)) spoiled.add(current);

      current = undefined;
      continue;
    }

    const key = Number(numbered[1]);

    numbers.push(key);

    if (texts.has(key)) spoiled.add(key);

    current = texts.has(key) ? undefined : key;
    last = current ?? last;

    if (current !== undefined) texts.set(key, (numbered[2] ?? "").trim());
  }

  for (const key of spoiled) texts.delete(key);

  return { texts, numbers, last };
}

function countsUp(numbers: number[]): boolean {
  return numbers.every((n, index) => n === index + 1);
}

function withoutRepeatedNumber(text: string, n: number, source: string): string {
  const prefix = `[${n}]`;

  if (!text.startsWith(prefix) || source.startsWith(prefix)) return text;

  return text.slice(prefix.length).trim();
}

function textsBySource(texts: Map<number, string>, sources: string[]): Map<number, string> {
  return new Map(
    [...texts].map(([n, text]) => [n, withoutRepeatedNumber(text, n, sources[n - 1] ?? "")]),
  );
}

function hasOwnOrdinals(texts: string[]): boolean {
  return countsUp(texts.map((text) => Number(ORDINAL.exec(text)?.[1])));
}

function withoutAddedOrdinals(texts: string[], sources: string[]): string[] {
  if (!hasOwnOrdinals(texts) || hasOwnOrdinals(sources)) return texts;

  return texts.map((text) => text.replace(ORDINAL, ""));
}

function linesInOrder(response: string, sources: string[]): Map<number, string> {
  const lines = response.split("\n").filter((line) => !CLOSING_LINE.test(line));
  const marked = lines.filter((line) => COPIED_PLACEHOLDER.test(line));

  if (marked.length > 0 && marked.length < lines.length) return new Map();

  const bare = lines.map((line) => line.replace(COPIED_PLACEHOLDER, "").trim());
  const texts = withoutAddedOrdinals(bare, sources);

  if (texts.length !== sources.length) return new Map();

  return new Map(texts.map((text, index) => [index + 1, text]));
}

export function decodeBatch(response: string, sources: string[]): Map<number, string> {
  const { texts, numbers } = numberedLines(response);

  if (numbers.length === 0) return linesInOrder(response, sources);

  if (!countsUp(numbers)) return new Map();

  if (numbers.length === sources.length) return textsBySource(texts, sources);

  if (sources.length !== 1 || texts.size !== numbers.length) return new Map();

  return new Map([[1, [...texts.values()].join(" ")]]);
}

function isOutOfStep(numbers: number[], sources: string[]): boolean {
  return !countsUp(numbers) || (sources.length > 1 && numbers.length > sources.length);
}

export function decodeStreamedBatch(partial: string, sources: string[]): Map<number, string> {
  const { texts, numbers, last } = numberedLines(partial);

  if (isOutOfStep(numbers, sources)) return new Map();

  if (last !== undefined) texts.delete(last);

  return textsBySource(texts, sources);
}

export function lineBeingWritten(partial: string, sources: string[]): Option<WrittenLine> {
  const written = partial.replace(STARTED_NUMBER, "");
  const { texts, numbers, last: n } = numberedLines(written);
  const text = n === undefined ? undefined : textsBySource(texts, sources).get(n);

  if (n === undefined || text === undefined || isOutOfStep(numbers, sources)) return Option.none();

  return Option.some({ n, text, isWhole: written !== partial });
}
