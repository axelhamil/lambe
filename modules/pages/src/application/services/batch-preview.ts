import type { SegmentDraft, SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import type { Block } from "@lambe/translation/domain/text/block";
import { nodesOf, translatedNodes } from "../../domain/batch/segment-reading";
import type { PassageReading } from "../sessions/passage-reading";
import type { PageWriter } from "./page-writer";

export class BatchPreview {
  private readonly whole = new Map<string, Block>();
  private readonly drafts = new Map<string, Block>();

  public constructor(
    private readonly writer: PageWriter,
    private readonly reading: PassageReading,
  ) {}

  public showDraft(block: Block, draft: SegmentDraft): void {
    if (draft.status === "withdrawn") {
      if (this.drafts.delete(draft.id)) this.writer.takeBack([block]);

      return;
    }

    const nodes = nodesOf(draft.markup);

    if (nodes.isNone() || !this.reading.isInSight(block.id.value)) return;

    this.drafts.set(draft.id, block);
    this.writer.draft(block, nodes.unwrap());
  }

  public showOutcome(block: Block, outcome: SegmentOutcome): void {
    const nodes = translatedNodes(outcome);
    const wasDrafted = this.drafts.delete(outcome.id);

    if (nodes.isSome()) {
      this.whole.set(outcome.id, block);
      this.writer.commit({ blockId: block.id, kind: "structured", nodes: nodes.unwrap() });

      return;
    }

    if (this.whole.delete(outcome.id) || wasDrafted) this.writer.takeBack([block]);
  }

  public isShownWhole(segmentId: string): boolean {
    return this.whole.has(segmentId);
  }

  public draftedKeys(): string[] {
    return [...this.drafts.values()].map(({ id }) => id.value);
  }

  public takeBack(): void {
    this.writer.takeBack([...this.whole.values(), ...this.drafts.values()]);
  }
}
