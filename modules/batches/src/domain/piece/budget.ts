import type { BatchSegment } from "./batch-format";
import { encodeBatch } from "./batch-format";

const CHARS_PER_TOKEN = 3;

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

const OUTPUT_SLACK_TOKENS = 64;

export function maxOutputTokens(inputTokens: number): number {
  return inputTokens * 2 + OUTPUT_SLACK_TOKENS;
}

function worstCaseTokens(text: string): number {
  return text.length;
}

export function largestOutputTokens(
  contextTokens: number,
  overheadTokens: number,
  input: string,
): number {
  return contextTokens - overheadTokens - worstCaseTokens(input);
}

export function maxInputTokens(contextTokens: number, overheadTokens: number): number {
  return Math.floor(((contextTokens - overheadTokens) * 10) / 23);
}

export interface BatchLimits {
  contextTokens: number;
  overheadTokens: number;
  inputTokens: number;
  pieceTokens: number;
  maxSegments: number;
}

export function batchLimits(
  contextTokens: number,
  overheadTokens: number,
  maxSegments: number,
): BatchLimits {
  const inputTokens = maxInputTokens(contextTokens, overheadTokens);
  const numberTokens = estimateTokens(encodeBatch([{ n: maxSegments, markup: "" }]));

  return {
    contextTokens,
    overheadTokens,
    inputTokens,
    pieceTokens: inputTokens - numberTokens,
    maxSegments,
  };
}

export function planBatches(
  segments: BatchSegment[],
  maxInputTokens: number,
  maxSegments: number,
): BatchSegment[][] {
  const batches: BatchSegment[][] = [];
  let current: BatchSegment[] = [];

  for (const segment of segments) {
    const candidate = [...current, segment];
    const fits =
      candidate.length <= maxSegments && estimateTokens(encodeBatch(candidate)) <= maxInputTokens;

    if (fits || current.length === 0) {
      current = candidate;
      continue;
    }

    batches.push(current);
    current = [segment];
  }

  if (current.length > 0) batches.push(current);

  return batches;
}
