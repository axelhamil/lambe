import type { Result } from "@lambe/kernel/result";
import type {
  SegmentFailureCode,
  SegmentOutcome,
} from "@lambe/translation/domain/contract/segment";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { parseMarkup } from "@lambe/translation/domain/text/markup";
import { missingGroups } from "../repair/structure-check";
import type { SegmentGroup } from "./segment-group";

export type GroupResult = Result<{ markup: string; fromCache: boolean }, SegmentFailureCode>;

function lostGroupsOf(source: string, markup: string): number {
  const nodes = (text: string): InlineNode[] => parseMarkup(text).unwrapOr([]);

  return missingGroups(nodes(source), nodes(markup));
}

export function translatedOutcome(
  id: string,
  group: SegmentGroup,
  markup: string,
  fromCache: boolean,
): SegmentOutcome {
  const lostGroups = lostGroupsOf(group.markup, markup);
  const outcome: SegmentOutcome = { id, status: "translated", markup, fromCache };

  return lostGroups > 0 ? { ...outcome, lostGroups } : outcome;
}

export function outcomeOf(id: string, group: SegmentGroup, result: GroupResult): SegmentOutcome {
  return result.match<SegmentOutcome>({
    ok: ({ markup, fromCache }) => translatedOutcome(id, group, markup, fromCache),
    fail: (code) => ({ id, status: "failed", code }),
  });
}

export function unansweredOutcome(id: string): SegmentOutcome {
  return { id, status: "failed", code: "RESPONSE_MISSING_SEGMENT" };
}
