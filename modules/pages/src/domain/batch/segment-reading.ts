import { Option } from "@lambe/kernel/option";
import type { SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { parseMarkup, plainTextOf } from "@lambe/translation/domain/text/markup";

export function nodesOf(markup: string): Option<InlineNode[]> {
  return parseMarkup(markup).match({
    ok: (nodes) => Option.some(nodes),
    fail: () => Option.none(),
  });
}

export function translatedNodes(outcome: SegmentOutcome | undefined): Option<InlineNode[]> {
  return outcome?.status === "translated" ? nodesOf(outcome.markup) : Option.none();
}

export function translatedText(outcome: SegmentOutcome | undefined): Option<string> {
  return outcome?.status === "translated" ? plainTextOf(outcome.markup) : Option.none();
}

export function wasTooLong(outcome: SegmentOutcome | undefined): boolean {
  return outcome?.status === "failed" && outcome.code === "SEGMENT_TOO_LONG";
}
