import type { SegmentOutcome, SegmentRequest } from "@lambe/translation/domain/contract/segment";
import type { Block } from "@lambe/translation/domain/text/block";
import type { BlockTranslation } from "@lambe/translation/domain/text/block-translation";
import { peelEdges } from "@lambe/translation/domain/text/edge-shell";
import { withoutEmptyGroups } from "@lambe/translation/domain/text/empty-groups";
import { toMarkup } from "@lambe/translation/domain/text/markup";
import { translatedNodes, wasTooLong } from "./segment-reading";

export interface BlockSegment extends SegmentRequest {
  block: Block;
}

export type Outcomes = Map<string, SegmentOutcome>;

export interface MissingBlock {
  block: Block;
  repairable: boolean;
}

export interface BatchReading {
  translations: BlockTranslation[];
  missing: MissingBlock[];
}

export interface BatchPlan {
  translations: BlockTranslation[];
  settled: Block[];
  refused: Block[];
}

export function wholeSegmentsOf(blocks: Block[]): BlockSegment[] {
  return blocks.map((block, index) => ({ id: `${index}`, markup: toMarkup(block.nodes), block }));
}

function wasSentWithMarkup(block: Block): boolean {
  const sent = withoutEmptyGroups(peelEdges(block.nodes).core);

  return sent.length > 1 || sent.some((node) => node.kind !== "text");
}

export function readReplies(segments: BlockSegment[], outcomes: Outcomes): BatchReading {
  const reading: BatchReading = { translations: [], missing: [] };

  for (const { id, block } of segments) {
    const outcome = outcomes.get(id);
    const nodes = translatedNodes(outcome);

    if (nodes.isSome()) {
      reading.translations.push({ blockId: block.id, kind: "structured", nodes: nodes.unwrap() });
      continue;
    }

    reading.missing.push({ block, repairable: wasTooLong(outcome) && wasSentWithMarkup(block) });
  }

  return reading;
}

export function repairableIn(missing: MissingBlock[]): Block[] {
  return missing.filter(({ repairable }) => repairable).map(({ block }) => block);
}

export function planOf(
  batch: Block[],
  { translations, missing }: BatchReading,
  near: MissingBlock[],
  repaired: BlockTranslation[],
): BatchPlan {
  const far = new Set(missing.filter((left) => !near.includes(left)).map(({ block }) => block));
  const repairedKeys = new Set(repaired.map(({ blockId }) => blockId.value));

  return {
    translations: [...translations, ...repaired],
    settled: batch.filter((block) => !far.has(block)),
    refused: near.map(({ block }) => block).filter(({ id }) => !repairedKeys.has(id.value)),
  };
}
