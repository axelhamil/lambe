import { Option } from "@lambe/kernel/option";
import type { BatchAnswer, PieceReadings } from "../answer/batch-answer";
import { isWorthRetrying, type PieceReading } from "../answer/piece-reading";
import {
  type BatchLimits,
  estimateTokens,
  largestOutputTokens,
  maxOutputTokens,
} from "../piece/budget";
import { encodedPieces, type Piece } from "../piece/piece";
import type { BatchForm } from "../prompt/prompt-adapter";

type AttemptStage = "batch" | "part" | "unit" | "repair";

export interface Attempt {
  pieces: Piece[];
  stage: AttemptStage;
  form: BatchForm;
  outputTokens: number;
}

export interface SortedReadings {
  final: [Piece, PieceReading][];
  failed: Piece[];
}

function usualOutputTokens(pieces: Piece[]): number {
  return maxOutputTokens(estimateTokens(encodedPieces(pieces)));
}

export function firstAttempt(pieces: Piece[]): Attempt {
  const isShortening = pieces.some(({ shortening }) => shortening !== undefined);

  return {
    pieces,
    stage: isShortening ? "unit" : "batch",
    form: "numbered",
    outputTokens: usualOutputTokens(pieces),
  };
}

export function repairAttempt(pieces: Piece[]): Attempt {
  return {
    pieces,
    stage: "repair",
    form: "numbered",
    outputTokens: usualOutputTokens(pieces),
  };
}

export function sameAttemptOn(pieces: Piece[], attempt: Attempt): Attempt {
  return { ...attempt, pieces, outputTokens: usualOutputTokens(pieces) };
}

export function longerAttempt(
  attempt: Attempt,
  { contextTokens, overheadTokens }: BatchLimits,
): Option<Attempt> {
  const input = encodedPieces(attempt.pieces);
  const outputTokens = largestOutputTokens(contextTokens, overheadTokens, input);

  if (outputTokens <= attempt.outputTokens) return Option.none();

  return Option.some({ ...attempt, stage: "unit", form: "bare", outputTokens });
}

export function wasCutAlone({ pieces }: Attempt, { isCut }: BatchAnswer): boolean {
  return isCut && pieces.length === 1 && pieces[0]?.shortening === undefined;
}

export function doubtfulPieces(
  { pieces, stage }: Attempt,
  { readings, leaked }: BatchAnswer,
): Piece[] {
  return pieces.filter(
    (piece) => leaked.includes(piece) || (stage === "unit" && readings.get(piece)?.isFailure),
  );
}

export function sortedReadings({ stage }: Attempt, readings: PieceReadings): SortedReadings {
  const final: [Piece, PieceReading][] = [];
  const failed: Piece[] = [];

  for (const [piece, reading] of readings) {
    if (stage !== "unit" && isWorthRetrying(piece, reading)) failed.push(piece);
    else final.push([piece, reading]);
  }

  return { final, failed };
}

function halvesOf(pieces: Piece[]): Piece[][] {
  const middle = Math.ceil(pieces.length / 2);

  return [pieces.slice(0, middle), pieces.slice(middle)];
}

function smallerParts({ pieces, stage }: Attempt, failed: Piece[]): Piece[][] {
  if (stage === "part") return failed.map((piece) => [piece]);

  return failed.length === pieces.length ? halvesOf(failed) : [failed];
}

export function smallerAttempts(attempt: Attempt, failed: Piece[]): Attempt[] {
  return smallerParts(attempt, failed)
    .filter((part) => part.length > 0)
    .map((part) => ({
      pieces: part,
      stage: part.length === 1 ? "unit" : "part",
      form: attempt.pieces.length === 1 ? "bare" : "numbered",
      outputTokens: usualOutputTokens(part),
    }));
}
