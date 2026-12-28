import type { SegmentRequest, Shortening } from "@lambe/translation/domain/contract/segment";

export interface SegmentGroup {
  key: string;
  markup: string;
  shortening: Shortening | undefined;
  ids: string[];
}

function identityOf({ markup, shortening }: SegmentRequest): string {
  return JSON.stringify([markup, shortening?.maxLength, shortening?.draft]);
}

export function alikeSegments(segments: SegmentRequest[]): SegmentRequest[][] {
  return [...Map.groupBy(segments, identityOf).values()];
}
