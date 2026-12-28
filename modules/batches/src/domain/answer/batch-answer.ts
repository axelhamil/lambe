import { Result } from "@lambe/kernel/result";
import { decodeBatch, decodeStreamedBatch } from "../piece/batch-format";
import { markupsOf, type Piece } from "../piece/piece";
import { hasLeak, type PieceReading, readPiece } from "./piece-reading";

export type PieceReadings = Map<Piece, PieceReading>;

export interface BatchAnswer {
  readings: PieceReadings;
  leaked: Piece[];
  isCut: boolean;
}

interface ModelReply {
  text: string;
  isCut: boolean;
}

export function tooLong(pieces: Piece[]): PieceReadings {
  return new Map(pieces.map((piece) => [piece, Result.fail("SEGMENT_TOO_LONG")]));
}

export function cutAnswer(pieces: Piece[]): BatchAnswer {
  return { readings: tooLong(pieces), leaked: pieces, isCut: true };
}

export function answerOf(pieces: Piece[], { text, isCut }: ModelReply): BatchAnswer {
  if (isCut && pieces.length === 1) return cutAnswer(pieces);

  const sources = markupsOf(pieces);
  const written = isCut ? decodeStreamedBatch(text, sources) : decodeBatch(text, sources);

  return {
    readings: new Map(
      pieces.map((piece, index) => [piece, readPiece(piece, written.get(index + 1))]),
    ),
    leaked: pieces.filter((piece, index) => hasLeak(piece, written.get(index + 1) ?? "")),
    isCut,
  };
}

export function withoutPieces(answer: BatchAnswer, left: Piece[]): BatchAnswer {
  const readings = new Map([...answer.readings].filter(([piece]) => !left.includes(piece)));

  return { ...answer, readings };
}

export function deliversSome({ readings }: BatchAnswer): boolean {
  return [...readings.values()].some((reading) => reading.isSuccess);
}
