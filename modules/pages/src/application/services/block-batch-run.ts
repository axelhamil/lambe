import { Result } from "@lambe/kernel/result";
import type {
  RequestPump,
  RequestScope,
} from "@lambe/translation/application/dispatch/request-pump";
import type { BatchTranslateOptions } from "@lambe/translation/application/ports/batch-translator";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { SegmentDraft, SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import type { Block } from "@lambe/translation/domain/text/block";
import type { BlockTranslation } from "@lambe/translation/domain/text/block-translation";
import {
  type BatchPlan,
  type BatchReading,
  type BlockSegment,
  type MissingBlock,
  readReplies,
  wholeSegmentsOf,
} from "../../domain/batch/batch-reading";
import type { LanguageTriage } from "../sessions/language-triage";
import type { PageBlocks } from "../sessions/page-blocks";
import type { PageVisit } from "../sessions/page-visits";
import type { PassageReading } from "../sessions/passage-reading";
import { BatchPreview } from "./batch-preview";
import type { BlockTranslator } from "./block-translator";
import type { PageWriter } from "./page-writer";
import type { SlotRepair } from "./slot-repair";

export interface BatchTools {
  blocks: PageBlocks;
  reading: PassageReading;
  triage: LanguageTriage;
  translator: BlockTranslator;
  repair: SlotRepair;
  writer: PageWriter;
}

export interface SentBatch {
  batch: Block[];
  visit: PageVisit;
  scope: RequestScope;
}

type RunningRequests = Pick<RequestPump<Block>, "isCurrent" | "release">;

function repairableIn(missing: MissingBlock[]): Block[] {
  return missing.filter(({ repairable }) => repairable).map(({ block }) => block);
}

export class BlockBatchRun {
  private readonly preview: BatchPreview;

  public constructor(
    private readonly sent: SentBatch,
    private readonly tools: BatchTools,
    private readonly running: RunningRequests,
  ) {
    this.preview = new BatchPreview(tools.writer, tools.reading);
  }

  public async translate(): Promise<Result<BatchPlan, ProviderError>> {
    const { batch, visit, scope } = this.sent;
    const sendable = await this.tools.triage.withoutTargetLanguage(batch);

    if (sendable.length === 0) return Result.ok({ translations: [], settled: batch, refused: [] });

    const segments = wholeSegmentsOf(sendable);
    const context = { visit, cachePolicy: this.tools.blocks.cachePolicyFor(batch) };
    const replies = await this.tools.translator.translate(segments, context, {
      signal: scope.signal,
      ...this.streamInto(segments),
    });

    if (replies.isFailure) return Result.fail(replies.getError());

    const awaited = segments.filter(({ id }) => !this.preview.isShownWhole(id));
    const reading = readReplies(awaited, replies.getValue());
    const near = this.stillWatched(reading.missing);
    const repairs = await this.tools.repair.repair(repairableIn(near), context, scope.signal);

    return repairs.map((repaired) => this.planOf(reading, near, repaired));
  }

  public takeBack(): void {
    this.preview.takeBack();
  }

  private stillWatched(missing: MissingBlock[]): MissingBlock[] {
    return missing.filter(({ block }) => this.tools.reading.isWatched(block.id.value));
  }

  private planOf(
    { translations, missing }: BatchReading,
    near: MissingBlock[],
    repaired: BlockTranslation[],
  ): BatchPlan {
    const far = new Set(missing.filter((left) => !near.includes(left)).map(({ block }) => block));
    const repairedKeys = new Set(repaired.map(({ blockId }) => blockId.value));

    return {
      translations: [...translations, ...repaired],
      settled: this.sent.batch.filter((block) => !far.has(block)),
      refused: near.map(({ block }) => block).filter(({ id }) => !repairedKeys.has(id.value)),
    };
  }

  private streamInto(segments: BlockSegment[]): BatchTranslateOptions {
    const sentAs = new Map(segments.map(({ id, block }) => [id, block]));

    return {
      onOutcome: (outcome) => this.receiveOutcome(sentAs.get(outcome.id), outcome),
      onDraft: (draft) => this.receiveDraft(sentAs.get(draft.id), draft),
    };
  }

  private receiveOutcome(block: Block | undefined, outcome: SegmentOutcome): void {
    const { batch, scope } = this.sent;

    if (!this.running.isCurrent(scope) || block === undefined) return;

    if (outcome.status === "translated") {
      this.running.release(scope);
      this.tools.blocks.finishMenus(batch.map(({ id }) => id.value));
    }

    this.preview.showOutcome(block, outcome);
  }

  private receiveDraft(block: Block | undefined, draft: SegmentDraft): void {
    if (!this.running.isCurrent(this.sent.scope) || block === undefined) return;

    this.preview.showDraft(block, draft);
    this.tools.blocks.finishMenus(this.preview.draftedKeys());
  }
}
