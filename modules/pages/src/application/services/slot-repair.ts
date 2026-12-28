import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { Block } from "@lambe/translation/domain/text/block";
import { type BlockTranslation, textSlots } from "@lambe/translation/domain/text/block-translation";
import { toMarkup } from "@lambe/translation/domain/text/markup";
import { fitSlots } from "@lambe/translation/domain/text/slot-edges";
import type { BlockSegment, Outcomes } from "../../domain/batch/batch-reading";
import { translatedText } from "../../domain/batch/segment-reading";
import type { LanguageTriage } from "../sessions/language-triage";
import type { BatchContext, BlockTranslator } from "./block-translator";

function slotId(blockIndex: number, slotIndex: number): string {
  return `${blockIndex}.${slotIndex}`;
}

function chunks<T>(items: T[], size: number): T[][] {
  const step = Math.max(1, size);

  return Array.from({ length: Math.ceil(items.length / step) }, (_, index) =>
    items.slice(index * step, (index + 1) * step),
  );
}

export class SlotRepair {
  public constructor(
    private readonly translator: BlockTranslator,
    private readonly triage: LanguageTriage,
    private readonly maxSegmentsPerRequest: number,
  ) {}

  public async repair(
    blocks: Block[],
    context: BatchContext,
    signal: AbortSignal,
  ): Promise<Result<BlockTranslation[], ProviderError>> {
    const segments = blocks.flatMap((block, index) => this.segmentsOf(block, index));
    const outcomes: Outcomes = new Map();

    for (const chunk of chunks(segments, this.maxSegmentsPerRequest)) {
      const replies = await this.translator.translate(chunk, context, { signal });

      if (replies.isFailure) return Result.fail(replies.getError());

      for (const [id, outcome] of replies.getValue()) outcomes.set(id, outcome);
    }

    return Result.ok(blocks.flatMap((block, index) => this.assemble(block, index, outcomes)));
  }

  private segmentsOf(block: Block, blockIndex: number): BlockSegment[] {
    return textSlots(block.nodes).flatMap((text, slotIndex) => {
      if (this.triage.isPlainText(text)) return [];

      return [
        { id: slotId(blockIndex, slotIndex), markup: toMarkup([{ kind: "text", text }]), block },
      ];
    });
  }

  private assemble(block: Block, blockIndex: number, outcomes: Outcomes): BlockTranslation[] {
    const slots = textSlots(block.nodes);
    const texts = slots.map((text, slotIndex) =>
      this.triage.isPlainText(text)
        ? Option.some(text)
        : translatedText(outcomes.get(slotId(blockIndex, slotIndex))),
    );

    if (texts.some((translated) => translated.isNone())) return [];

    const fitted = fitSlots(
      slots,
      texts.map((translated) => translated.unwrap()),
    );

    return [{ blockId: block.id, kind: "text-slots", texts: fitted }];
  }
}
