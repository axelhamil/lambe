import type { Option } from "@lambe/kernel/option";
import type { Pause } from "@lambe/translation/application/dispatch/pause";
import {
  RequestPump,
  type RequestScope,
} from "@lambe/translation/application/dispatch/request-pump";
import type { ProviderCapacity } from "@lambe/translation/application/ports/provider-capacity";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { ProximityRank } from "@lambe/translation/domain/dispatch/translation-queue";
import type { Block } from "@lambe/translation/domain/text/block";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { PageStanding } from "../../domain/translation/page-standing";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { SentRequest, TranslateBatchUseCase } from "../use-cases/translate-batch.use-case";
import { BlockDispatch, type RequestSizes } from "./block-dispatch";
import type { LanguageTriage } from "./language-triage";
import type { PageBlocks } from "./page-blocks";
import type { PageVisits } from "./page-visits";

export interface RequestLimits extends RequestSizes {
  capacity: ProviderCapacity;
  maxConcurrency: number;
  pause?: Pause;
}

export interface BlockRequestsDeps {
  page: PageTranslation;
  visits: PageVisits;
  blocks: PageBlocks;
  triage: LanguageTriage;
  translateBatch: TranslateBatchUseCase;
  limits: RequestLimits;
}

type DrainListener = (failure: Option<ProviderError>) => void;

export class BlockRequests {
  private readonly pump: RequestPump<Block>;
  private readonly dispatch: BlockDispatch;
  private tellDrained: DrainListener = () => undefined;

  public constructor(private readonly deps: BlockRequestsDeps) {
    const { blocks, limits, translateBatch } = deps;

    this.pump = new RequestPump<Block>(
      {
        canPump: () => this.canPump(),
        take: (free, concurrency) => this.take(free, concurrency),
        run: (batch, scope) => translateBatch.execute({ batch, request: this.sentAs(scope) }),
        leftOut: () => this.leftOut(),
        requeue: (batch) => this.requeue(batch),
        keyOf: (block) => block.id.value,
        drained: (failure) => this.tellDrained(failure),
      },
      limits,
    );
    this.dispatch = new BlockDispatch(blocks, this.pump, limits);
  }

  public whenDrained(listener: DrainListener): void {
    this.tellDrained = listener;
  }

  public schedule(): void {
    if (this.deps.page.isShowingTranslation() && this.dispatch.holdsMainTextOnScreen())
      this.makeRoomForMainText();

    this.pump.schedule();
  }

  public add(blocks: Block[]): void {
    this.sortPlain(blocks);

    for (const block of blocks) {
      this.deps.blocks.add(block);
      this.pump.forgive(block.id.value);
      this.dispatch.enqueueIfIdle(block.id.value);
    }
  }

  public sortPlain(blocks: Block[]): void {
    for (const block of blocks) {
      const plain = this.deps.triage.isPlain(block);

      this.deps.blocks.markPlain(block.id.value, plain);

      if (plain) this.dispatch.drop(block.id);
    }
  }

  public locate(id: BlockId, rank: Option<ProximityRank>): void {
    this.deps.blocks.locate(id.value, rank);

    if (rank.isSome()) {
      this.dispatch.enqueueIfIdle(id.value);

      return;
    }

    this.dispatch.drop(id);
    this.cancelIfFar(id.value);
  }

  public remove(id: BlockId): void {
    this.dispatch.drop(id);
    this.deps.blocks.forget(id.value);
    this.pump.forgive(id.value);
    this.cancelIfFar(id.value);
  }

  public reopen(key: string): void {
    this.deps.blocks.reopen(key);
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
    this.deps.blocks.startOver();
  }

  public hasQueued(): boolean {
    return !this.dispatch.isEmpty();
  }

  public standing(): PageStanding {
    const { blocks } = this.deps;

    return {
      isComplete: !this.pump.isPumping() && this.dispatch.isEmpty() && blocks.areAllLocated(),
      untranslated: this.leftOriginal().length,
      progress: blocks.progress(),
    };
  }

  public leftOriginal(): string[] {
    return this.deps.blocks
      .all()
      .map(({ id }) => id.value)
      .filter((key) => this.isLeftOriginal(key));
  }

  public isLeftOriginal(key: string): boolean {
    return this.deps.blocks.isRefused(key) || this.isSetAside(key);
  }

  public whenIdle(): Promise<void> {
    return this.pump.whenIdle();
  }

  private isSetAside(key: string): boolean {
    return !this.deps.blocks.isSettled(key) && this.pump.gaveUpOn(key);
  }

  private canPump(): boolean {
    return this.deps.visits.hasBegun() && this.deps.page.expectsReplies();
  }

  private sentAs(scope: RequestScope): SentRequest {
    return {
      signal: scope.signal,
      isCurrent: () => this.pump.isCurrent(scope),
      release: () => this.pump.release(scope),
    };
  }

  private makeRoomForMainText(): void {
    const cancelled = this.pump.makeRoom((keys) => keys.every((key) => this.givesPlace(key)));

    this.deps.blocks.finishMenus(cancelled);
  }

  private givesPlace(key: string): boolean {
    return !this.deps.page.awaitsPassage(key) && this.dispatch.givesPlace(key);
  }

  private cancelIfFar(key: string): void {
    this.pump.abortWhere(
      (keys) => keys.includes(key) && !keys.some((other) => this.deps.blocks.isWatched(other)),
    );
  }

  private take(free: number, concurrency: number): Block[][] {
    const asked = this.takeAsked(free);

    if (asked.length > 0 || !this.deps.page.isShowingTranslation()) return asked;

    const first = this.dispatch.takeFirst();

    if (first.isNone()) return this.dispatch.take(free, concurrency);

    if (this.deps.limits.capacity.concurrency().isSome()) this.pump.lead();

    return [first.unwrap()];
  }

  private takeAsked(free: number): Block[][] {
    const next = this.deps.blocks
      .awaited()
      .filter(({ id: { value } }) => !this.pump.isInFlight(value) && !this.isLeftOriginal(value))
      .slice(0, free);

    for (const { id } of next) this.dispatch.drop(id);

    return next.map((block) => [block]);
  }

  private leftOut(): Block[] {
    const { blocks, page } = this.deps;

    if (page.isShowingTranslation() && !this.dispatch.isEmpty()) return [];

    const wanted = page.isShowingTranslation() ? blocks.nearestFirst() : blocks.awaited();

    return wanted.filter(({ id }) => this.isSetAside(id.value));
  }

  private requeue(batch: Block[]): void {
    for (const { id } of batch) this.dispatch.enqueue(id.value);
  }
}
