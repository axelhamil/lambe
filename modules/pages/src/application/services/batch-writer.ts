import type { SegmentDraft, SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import type { Block } from "@lambe/translation/domain/text/block";
import type { BlockTranslation } from "@lambe/translation/domain/text/block-translation";
import { nodesOf, translatedNodes } from "../../domain/batch/segment-reading";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { PageSurface } from "../ports/page-surface";
import type { PageBlocks } from "../sessions/page-blocks";

export class BatchWriter {
  private readonly whole = new Map<string, Block>();
  private readonly drafts = new Map<string, Block>();

  public constructor(
    private readonly surface: PageSurface,
    private readonly blocks: PageBlocks,
    private readonly page: PageTranslation,
  ) {}

  public commit(translation: BlockTranslation): void {
    if (this.surface.commit(translation).isSuccess) return;

    this.blocks.forget(translation.blockId.value);
    this.page.forgetPassage(translation.blockId.value);
  }

  public showDraft(block: Block, draft: SegmentDraft): void {
    if (draft.status === "withdrawn") {
      if (this.drafts.delete(draft.id)) this.surface.revert(block.id);

      return;
    }

    const nodes = nodesOf(draft.markup);

    if (nodes.isNone() || !this.blocks.isInSight(block.id.value)) return;

    this.drafts.set(draft.id, block);
    this.surface.draft({ blockId: block.id, kind: "structured", nodes: nodes.unwrap() });
  }

  public showOutcome(block: Block, outcome: SegmentOutcome): void {
    const nodes = translatedNodes(outcome);
    const wasDrafted = this.drafts.delete(outcome.id);

    if (nodes.isSome()) {
      this.whole.set(outcome.id, block);
      this.commit({ blockId: block.id, kind: "structured", nodes: nodes.unwrap() });

      return;
    }

    if (this.whole.delete(outcome.id) || wasDrafted) this.surface.revert(block.id);
  }

  public hasWritten(segmentId: string): boolean {
    return this.whole.has(segmentId);
  }

  public draftedKeys(): string[] {
    return [...this.drafts.values()].map(({ id }) => id.value);
  }

  public takeBack(): void {
    for (const { id } of [...this.whole.values(), ...this.drafts.values()]) this.surface.revert(id);
  }
}
