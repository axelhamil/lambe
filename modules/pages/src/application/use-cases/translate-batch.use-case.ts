import type { EventPublisher } from "@lambe/kernel/event-bus";
import { Result } from "@lambe/kernel/result";
import { settle } from "@lambe/translation/application/dispatch/settle";
import type { BatchTranslateOptions } from "@lambe/translation/application/ports/batch-translator";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { SegmentDraft, SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import type { Block } from "@lambe/translation/domain/text/block";
import {
  type BatchPlan,
  type BlockSegment,
  type MissingBlock,
  planOf,
  readReplies,
  repairableIn,
  wholeSegmentsOf,
} from "../../domain/batch/batch-reading";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { PageSurface } from "../ports/page-surface";
import { BatchWriter } from "../services/batch-writer";
import type { BlockTranslator } from "../services/block-translator";
import type { SlotRepair } from "../services/slot-repair";
import type { LanguageTriage } from "../sessions/language-triage";
import type { PageBlocks } from "../sessions/page-blocks";
import type { PageViewers } from "../sessions/page-viewers";
import type { PageVisit, PageVisits } from "../sessions/page-visits";

export interface SentRequest {
  signal: AbortSignal;
  isCurrent(): boolean;
  release(): void;
}

export interface TranslateBatchInput {
  batch: Block[];
  request: SentRequest;
}

export interface TranslateBatchDeps {
  page: PageTranslation;
  visits: PageVisits;
  blocks: PageBlocks;
  triage: LanguageTriage;
  translator: BlockTranslator;
  repair: SlotRepair;
  surface: PageSurface;
  viewers: PageViewers;
  events: EventPublisher;
}

interface RunningBatch extends TranslateBatchInput {
  visit: PageVisit;
  writer: BatchWriter;
}

export class TranslateBatchUseCase {
  public constructor(private readonly deps: TranslateBatchDeps) {}

  public async execute(input: TranslateBatchInput): Promise<Result<void, ProviderError>> {
    const { visits, surface, blocks, page } = this.deps;
    const visit = visits.current();

    if (visit === undefined) return Result.ok();

    const writer = new BatchWriter(surface, blocks, page);
    const plan = await settle(this.translate({ ...input, visit, writer }));
    const isStale = !input.request.isCurrent() || input.request.signal.aborted;

    if (!isStale && plan.isSuccess) this.apply(plan.getValue(), writer);
    else writer.takeBack();

    return plan.map(() => undefined);
  }

  private async translate(running: RunningBatch): Promise<Result<BatchPlan, ProviderError>> {
    const { blocks, repair, translator, triage } = this.deps;
    const { batch, request, visit, writer } = running;
    const sendable = await triage.withoutTargetLanguage(batch);

    if (sendable.length === 0) return Result.ok({ translations: [], settled: batch, refused: [] });

    const segments = wholeSegmentsOf(sendable);
    const context = { visit, cachePolicy: blocks.cachePolicyFor(batch) };
    const replies = await translator.translate(segments, context, {
      signal: request.signal,
      ...this.streamInto(running, segments),
    });

    if (replies.isFailure) return Result.fail(replies.getError());

    const awaited = segments.filter(({ id }) => !writer.hasWritten(id));
    const reading = readReplies(awaited, replies.getValue());
    const near = this.stillWatched(reading.missing);
    const repairs = await repair.repair(repairableIn(near), context, request.signal);

    return repairs.map((repaired) => planOf(batch, reading, near, repaired));
  }

  private stillWatched(missing: MissingBlock[]): MissingBlock[] {
    return missing.filter(({ block }) => this.deps.blocks.isWatched(block.id.value));
  }

  private streamInto(running: RunningBatch, segments: BlockSegment[]): BatchTranslateOptions {
    const sentAs = new Map(segments.map(({ id, block }) => [id, block]));
    const receive = (segmentId: string, show: (block: Block) => void): void => {
      const block = sentAs.get(segmentId);

      if (block !== undefined && running.request.isCurrent()) show(block);
    };

    return {
      onOutcome: (outcome) =>
        receive(outcome.id, (block) => this.showOutcome(running, block, outcome)),
      onDraft: (draft) => receive(draft.id, (block) => this.showDraft(running, block, draft)),
    };
  }

  private showOutcome(
    { batch, request, writer }: RunningBatch,
    block: Block,
    outcome: SegmentOutcome,
  ): void {
    if (outcome.status === "translated") {
      request.release();
      this.deps.blocks.finishMenus(batch.map(({ id }) => id.value));
    }

    writer.showOutcome(block, outcome);
    this.publish();
  }

  private showDraft({ writer }: RunningBatch, block: Block, draft: SegmentDraft): void {
    writer.showDraft(block, draft);
    this.deps.blocks.finishMenus(writer.draftedKeys());
  }

  private apply({ translations, settled, refused }: BatchPlan, writer: BatchWriter): void {
    const { blocks, page, viewers } = this.deps;

    blocks.settle(settled);
    blocks.refuse(refused);

    for (const translation of translations) writer.commit(translation);

    for (const { id } of settled) if (!blocks.isRefused(id.value)) page.answerPassage(id.value);

    this.publish();

    if (page.advance(blocks.progress())) viewers.tellState();
  }

  private publish(): void {
    this.deps.events.publish(this.deps.page.pullDomainEvents());
  }
}
