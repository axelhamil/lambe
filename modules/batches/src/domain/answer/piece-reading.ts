import { Result } from "@lambe/kernel/result";
import type { SegmentFailureCode } from "@lambe/translation/domain/contract/segment";
import { toMarkup } from "@lambe/translation/domain/text/markup";
import { parseTolerant } from "@lambe/translation/domain/text/tolerant-markup";
import { isOverlong } from "../piece/overlong";
import { isTagged, type Piece, type PieceResult } from "../piece/piece";
import { isWhole, type Reading, readAnswer } from "../repair/sentence-reading";
import { inventsTags, withoutStrayMarks } from "../repair/stray-marks";

export type PieceReading = Result<Reading, SegmentFailureCode>;

export function readPiece({ nodes }: Piece, written: string | undefined): PieceReading {
  if (written === undefined) return Result.fail("RESPONSE_MISSING_SEGMENT");

  return readAnswer(nodes, withoutStrayMarks(nodes, parseTolerant(written))).mapError(
    (error): SegmentFailureCode => error.code,
  );
}

export function markupOf(reading: PieceReading): PieceResult {
  return reading.map(({ nodes }) => toMarkup(nodes));
}

function isReadable(piece: Piece, reading: Reading): boolean {
  return reading.flaws === 0 || (isTagged(piece) && isWhole(reading));
}

export function earlyMarkup(piece: Piece, written: string): PieceResult {
  const reading = readPiece(piece, written).flatMap(
    (read): PieceReading =>
      isReadable(piece, read) ? Result.ok(read) : Result.fail("PLACEHOLDER_LOST"),
  );

  return markupOf(reading);
}

export function hasLeak({ markup }: Piece, written: string): boolean {
  return isOverlong(markup, written) || inventsTags(markup, written);
}

export function isWorthRetrying(piece: Piece, reading: PieceReading): boolean {
  if (reading.isSuccess) return reading.getValue().flaws > 0 && !isTagged(piece);

  const code = reading.getError();

  if (code === "SEGMENT_TOO_LONG") return false;

  return code === "RESPONSE_MISSING_SEGMENT" || !isTagged(piece);
}
