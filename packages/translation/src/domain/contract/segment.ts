import type { MarkupErrorCode } from "../text/markup";

export interface Shortening {
  draft: string;
  maxLength: number;
}

export interface SegmentRequest {
  id: string;
  markup: string;
  shortening?: Shortening;
}

export type SegmentFailureCode = MarkupErrorCode | "SEGMENT_TOO_LONG" | "RESPONSE_MISSING_SEGMENT";

export type SegmentOutcome =
  | { id: string; status: "translated"; markup: string; fromCache: boolean; lostGroups?: number }
  | { id: string; status: "failed"; code: SegmentFailureCode };

export type SegmentDraft =
  { id: string; status: "written"; markup: string } | { id: string; status: "withdrawn" };
