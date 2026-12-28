import type { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { Pause } from "@lambe/translation/application/dispatch/pause";
import {
  RequestPump,
  type RequestScope,
} from "@lambe/translation/application/dispatch/request-pump";
import { settle } from "@lambe/translation/application/dispatch/settle";
import type { ProviderCapacity } from "@lambe/translation/application/ports/provider-capacity";
import type { ViewStateStore } from "@lambe/translation/application/view-state";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { ProximityRank } from "@lambe/translation/domain/dispatch/translation-queue";
import type { Block } from "@lambe/translation/domain/text/block";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { BatchPlan } from "../../domain/batch/batch-reading";
import { type BatchTools, BlockBatchRun } from "../services/block-batch-run";
import { BlockDispatch, type RequestSizes } from "./block-dispatch";
import type { PageVisits } from "./page-visits";

export interface RequestLimits extends RequestSizes {
  capacity: ProviderCapacity;
  maxConcurrency: number;
  pause?: Pause;
}

export interface BlockRequestsDeps {
  views: ViewStateStore;
  visits: PageVisits;
  tools: BatchTools;
  limits: RequestLimits;
  drained: (failure: Option<ProviderError>) => void;
}

export class BlockRequests {
  private readonly dispatch: BlockDispatch;
  private readonly pump: RequestPump<Block>;

  public constructor(private readonly deps: BlockRequestsDeps) {
    const { tools, limits, drained } = deps;

    this.dispatch = new BlockDispatch(tools.blocks, (key) => this.pump.isInFlight(key), limits);
    this.pump = new RequestPump<Block>(
      {
        canPump: () => this.canPump(),
        take: (free, concurrency) => this.take(free, concurrency),
        run: (batch, scope) => this.run(batch, scope),
        leftOut: () => this.leftOut(),
        requeue: (batch) => this.requeue(batch),
        keyOf: (block) => block.id.value,
        drained,
      },
      limits,
    );
  }

  public schedule(): void {
    if (this.deps.views.isShowingTranslation() && this.dispatch.holdsMainTextOnScreen())
      this.makeRoomForMainText();

    this.pump.schedule();
  }

  public add(blocks: Block[]): void {
    this.sortPlain(blocks);

    for (const block of blocks) {
      this.deps.tools.blocks.add(block);
      this.pump.forgive(block.id.value);
      this.dispatch.enqueueIfIdle(block.id.value);
    }
  }

  public sortPlain(blocks: Block[]): void {
    for (const block of blocks) {
      const plain = this.deps.tools.triage.isPlain(block);

      this.deps.tools.blocks.markPlain(block.id.value, plain);

      if (plain) this.dispatch.drop(block.id);
    }
  }

  public locate(id: BlockId, rank: Option<ProximityRank>): void {
    this.deps.tools.blocks.locate(id.value, rank);

    if (rank.isSome()) {
      this.dispatch.enqueueIfIdle(id.value);

      return;
    }

    this.dispatch.drop(id);
    this.cancelIfFar(id.value);
  }

  public remove(id: BlockId): void {
    const key = id.value;

    this.dispatch.drop(id);
    this.deps.tools.blocks.forget(key);
    this.deps.tools.reading.forget(key);
    this.pump.forgive(key);
    this.cancelIfFar(key);
  }

  public reopen(key: string): void {
    this.deps.tools.blocks.reopen(key);
    this.pump.forgive(key);
  }

  public enqueueNear(): void {
    this.dispatch.enqueueNear();
  }

  public cancelAll(): void {
    this.pump.cancelAll();
  }

  public cancelAlone(key: string): void {
    this.pump.abortWhere((keys) => keys.every((other) => other === key));
  }

  public startOver(): void {
    this.pump.cancelAll();
    this.dispatch.startOver();
  }

  public gaveUpOn(key: string): boolean {
    return this.pump.gaveUpOn(key);
  }

  public hasQueued(): boolean {
    return !this.dispatch.isEmpty();
  }

  public areDone(): boolean {
    return !this.pump.isPumping() && this.dispatch.isEmpty();
  }

  public whenIdle(): Promise<void> {
    return this.pump.whenIdle();
  }

  private canPump(): boolean {
    const { views, visits, tools } = this.deps;

    if (!visits.hasBegun()) return false;

    if (views.isShowingTranslation()) return true;

    return views.current().kind === "original" && tools.reading.waiting().length > 0;
  }

  private makeRoomForMainText(): void {
    const cancelled = this.pump.makeRoom((keys) => keys.every((key) => this.givesPlace(key)));

    this.deps.tools.blocks.finishMenus(cancelled);
  }

  private givesPlace(key: string): boolean {
    return !this.deps.tools.reading.isAsked(key) && this.dispatch.givesPlace(key);
  }

  private cancelIfFar(key: string): void {
    const { reading } = this.deps.tools;

    this.pump.abortWhere(
      (keys) => keys.includes(key) && !keys.some((other) => reading.isWatched(other)),
    );
  }

  private take(free: number, concurrency: number): Block[][] {
    const asked = this.takeAsked(free);

    if (asked.length > 0 || !this.deps.views.isShowingTranslation()) return asked;

    const first = this.dispatch.takeFirst();

    if (first.isNone()) return this.dispatch.take(free, concurrency);

    if (this.deps.limits.capacity.concurrency().isSome()) this.pump.lead();

    return [first.unwrap()];
  }

  private takeAsked(free: number): Block[][] {
    const { blocks, reading } = this.deps.tools;
    const next = reading
      .waitingBlocks()
      .filter(({ id: { value } }) => !this.pump.isInFlight(value) && !blocks.isLeftOriginal(value))
      .slice(0, free);

    for (const { id } of next) this.dispatch.drop(id);

    return next.map((block) => [block]);
  }

  private leftOut(): Block[] {
    const { blocks, reading } = this.deps.tools;

    if (!this.deps.views.isShowingTranslation())
      return reading.waitingBlocks().filter(({ id }) => blocks.isSetAside(id.value));

    return this.dispatch.isEmpty() ? blocks.nearSetAside() : [];
  }

  private requeue(batch: Block[]): void {
    for (const { id } of batch) this.dispatch.enqueue(id.value);
  }

  private async run(batch: Block[], scope: RequestScope): Promise<Result<void, ProviderError>> {
    const visit = this.deps.visits.current();

    if (visit === undefined) return Result.ok();

    const run = new BlockBatchRun({ batch, visit, scope }, this.deps.tools, this.pump);
    const plan = await settle(run.translate());
    const stale = !this.pump.isCurrent(scope) || scope.signal.aborted;

    if (!stale && plan.isSuccess) this.apply(plan.getValue());
    else run.takeBack();

    return plan.map(() => undefined);
  }

  private apply({ translations, settled, refused }: BatchPlan): void {
    const { blocks, reading, writer } = this.deps.tools;

    blocks.settle(settled);
    blocks.refuse(refused);

    for (const translation of translations) writer.commit(translation);

    for (const { id } of settled) if (!blocks.isRefused(id.value)) reading.answer(id.value);

    this.deps.views.advance(blocks.progress());
  }
}
