import { Result } from "@lambe/kernel/result";
import { appendNode, type InlineNode } from "@lambe/translation/domain/text/inline-node";
import { toMarkup } from "@lambe/translation/domain/text/markup";
import { sentencesOf, textSentences } from "@lambe/translation/domain/text/sentences";
import { estimateTokens } from "./budget";

interface SegmentTooLong {
  code: "SEGMENT_TOO_LONG";
}

const WORD_PATTERN = /\s*\S+\s*/g;

function pack<T>(units: T[], fits: (piece: T) => boolean, join: (left: T, right: T) => T): T[] {
  const pieces: T[] = [];
  let current: T | undefined;

  for (const unit of units) {
    const candidate = current === undefined ? unit : join(current, unit);

    if (current === undefined || fits(candidate)) {
      current = candidate;
      continue;
    }

    pieces.push(current);
    current = unit;
  }

  if (current !== undefined) pieces.push(current);

  return pieces;
}

function hardSplit(word: string, fits: (text: string) => boolean): string[] {
  return pack(Array.from(word), fits, (left, right) => left + right);
}

function splitText(text: string, fits: (text: string) => boolean): string[] {
  const units = textSentences(text).flatMap((sentence) => {
    if (fits(sentence)) return [sentence];

    const words = sentence.match(WORD_PATTERN) ?? [sentence];

    return words.flatMap((word) => (fits(word) ? [word] : hardSplit(word, fits)));
  });

  return pack(units, fits, (left, right) => left + right);
}

function joinNodes(left: InlineNode[], right: InlineNode[]): InlineNode[] {
  return right.reduce(appendNode, left);
}

export function splitNodes(
  nodes: InlineNode[],
  maxTokens: number,
): Result<InlineNode[][], SegmentTooLong> {
  const fits = (piece: InlineNode[]): boolean => estimateTokens(toMarkup(piece)) <= maxTokens;

  if (fits(nodes)) return Result.ok([nodes]);

  const units: InlineNode[][] = [];

  for (const chunk of sentencesOf(nodes)) {
    const [only] = chunk;

    if (fits(chunk)) {
      units.push(chunk);
      continue;
    }

    if (chunk.length !== 1 || only?.kind !== "text")
      return Result.fail({ code: "SEGMENT_TOO_LONG" });

    const pieces = splitText(only.text, (text) => fits([{ kind: "text", text }]));
    units.push(...pieces.map((text): InlineNode[] => [{ kind: "text", text }]));
  }

  return Result.ok(pack(units, fits, joinNodes));
}
