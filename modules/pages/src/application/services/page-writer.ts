import type { Block } from "@lambe/translation/domain/text/block";
import type { BlockTranslation } from "@lambe/translation/domain/text/block-translation";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import type { PageSurface } from "../ports/page-surface";
import type { PageBlocks } from "../sessions/page-blocks";
import type { PassageReading } from "../sessions/passage-reading";

export class PageWriter {
  public constructor(
    private readonly surface: PageSurface,
    private readonly blocks: PageBlocks,
    private readonly reading: PassageReading,
  ) {}

  public commit(translation: BlockTranslation): void {
    const committed = this.surface.commit(translation);

    if (committed.isSuccess) return;

    this.blocks.forget(translation.blockId.value);
    this.reading.forget(translation.blockId.value);
  }

  public draft(block: Block, nodes: InlineNode[]): void {
    this.surface.draft({ blockId: block.id, kind: "structured", nodes });
  }

  public takeBack(blocks: Block[]): void {
    for (const { id } of blocks) this.surface.revert(id);
  }
}
