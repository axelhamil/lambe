import type { Result } from "@lambe/kernel/result";
import type { SegmentFailureCode, Shortening } from "@lambe/translation/domain/contract/segment";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import type { SegmentGroup } from "../segment/segment-group";
import { type BatchSegment, encodeBatch } from "./batch-format";
import { type BatchLimits, planBatches } from "./budget";

export interface Piece {
  group: SegmentGroup;
  nodes: InlineNode[];
  markup: string;
  separator: string;
  shortening: Shortening | undefined;
}

export type PieceResult = Result<string, SegmentFailureCode>;

const PLACEHOLDER = /<(?:x\d+\/|g\d+)>/;

export function isTagged({ markup }: Piece): boolean {
  return PLACEHOLDER.test(markup);
}

export function markupsOf(pieces: Piece[]): string[] {
  return pieces.map(({ markup }) => markup);
}

function numbered(pieces: Piece[]): BatchSegment[] {
  return pieces.map(({ markup }, index) => ({ n: index + 1, markup }));
}

export function encodedPieces(pieces: Piece[]): string {
  return encodeBatch(numbered(pieces));
}

export function batchesOf(pieces: Piece[], { inputTokens, maxSegments }: BatchLimits): Piece[][] {
  return planBatches(numbered(pieces), inputTokens, maxSegments).map((batch) =>
    batch.flatMap(({ n }) => pieces[n - 1] ?? []),
  );
}
