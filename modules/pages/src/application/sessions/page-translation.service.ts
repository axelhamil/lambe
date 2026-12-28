import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { Pause } from "@lambe/translation/application/dispatch/pause";
import {
  RequestPump,
  type RequestScope,
} from "@lambe/translation/application/dispatch/request-pump";
import { settle } from "@lambe/translation/application/dispatch/settle";
import type {
  BatchTranslateOptions,
  BatchTranslator,
} from "@lambe/translation/application/ports/batch-translator";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import type { ProviderCapacity } from "@lambe/translation/application/ports/provider-capacity";
import { sourceLanguageOf } from "@lambe/translation/application/source-language";
import {
  type TranslationProgress,
  translatedView,
  translatingView,
  ViewStateSource,
} from "@lambe/translation/application/view-state";
import type { CachePolicy } from "@lambe/translation/domain/contract/cache-policy";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import type {
  SegmentDraft,
  SegmentOutcome,
  SegmentRequest,
} from "@lambe/translation/domain/contract/segment";
import {
  needsSurroundings,
  type Surroundings,
} from "@lambe/translation/domain/contract/surroundings";
import {
  type ProximityRank,
  type QueueStep,
  type TextMeasure,
  TranslationQueue,
  VISIBLE_MAIN_TEXT,
} from "@lambe/translation/domain/dispatch/translation-queue";
import {
  foreignLanguageOf,
  isTooShortToDetect,
  shouldSkipBlock,
} from "@lambe/translation/domain/language/skip-policy";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { Block, TranslatedRole } from "@lambe/translation/domain/text/block";
import {
  type BlockTranslation,
  letterCount,
  textSlots,
} from "@lambe/translation/domain/text/block-translation";
import { peelEdges } from "@lambe/translation/domain/text/edge-shell";
import { withoutEmptyGroups } from "@lambe/translation/domain/text/empty-groups";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { parseMarkup, plainTextOf, toMarkup } from "@lambe/translation/domain/text/markup";
import { hasNothingToTranslate } from "@lambe/translation/domain/text/nothing-to-translate";
import { fitSlots } from "@lambe/translation/domain/text/slot-edges";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { PageSurface, SurfaceView } from "../ports/page-surface";
import { Passages, type PassagesListener } from "../services/passages";

export type { ViewState } from "@lambe/translation/application/view-state";

export interface PageTranslationDeps {
  surface: PageSurface;
  translator: BatchTranslator;
  capacity: ProviderCapacity;
  detector: LanguageDetector;
  target: LanguageCode;
  maxConcurrency: number;
  maxSegmentsPerRequest: number;
  firstRequestSegments: number;
  pause?: Pause;
}

interface Session {
  brief: PageBrief;
  source: Promise<Option<LanguageCode>>;
}

interface BatchPlan {
  translations: BlockTranslation[];
  settled: Block[];
  refused: Block[];
}

interface Shown {
  whole: Map<string, Block>;
  drafts: Map<string, Block>;
}

type Outcomes = Map<string, SegmentOutcome>;

interface BlockSegment extends SegmentRequest {
  block: Block;
}

function nodesOf(markup: string): Option<InlineNode[]> {
  return parseMarkup(markup).match({
    ok: (nodes) => Option.some(nodes),
    fail: () => Option.none(),
  });
}

function structuredNodes(outcome: SegmentOutcome | undefined): Option<InlineNode[]> {
  return outcome?.status === "translated" ? nodesOf(outcome.markup) : Option.none();
}

function plainText(outcome: SegmentOutcome | undefined): Option<string> {
  if (outcome?.status !== "translated") return Option.none();

  return plainTextOf(outcome.markup);
}

function isTooLong(outcome: SegmentOutcome | undefined): boolean {
  return outcome?.status === "failed" && outcome.code === "SEGMENT_TOO_LONG";
}

function contentLength(block: Block): number {
  return textSlots(block.nodes).join("").trim().length;
}

function wasSentWithMarkup(block: Block): boolean {
  const sent = withoutEmptyGroups(peelEdges(block.nodes).core);

  return sent.length > 1 || sent.some((node) => node.kind !== "text");
}

function briefSignature(brief: PageBrief): string {
  return JSON.stringify([brief.url, brief.title]);
}

function addressOf({ url }: PageBrief): string {
  return url.split("#")[0] ?? "";
}

function untranslatable(): ProviderError {
  return providerError("PROVIDER_BAD_RESPONSE", "The model could not translate this passage.");
}

function chunks<T>(items: T[], size: number): T[][] {
  const step = Math.max(1, size);

  return Array.from({ length: Math.ceil(items.length / step) }, (_, index) =>
    items.slice(index * step, (index + 1) * step),
  );
}

function balancedRuns<T>(
  items: T[],
  parts: number,
  maxSize: number,
  weight: (item: T) => number,
): T[][] {
  const weights = items.map(weight);
  const total = weights.reduce((sum, value) => sum + value, 0);
  const runs: T[][] = [];
  let run: T[] = [];
  let reached = 0;

  items.forEach((item, index) => {
    run.push(item);
    reached += weights[index] ?? 0;

    const left = items.length - index - 1;
    const partsLeft = parts - runs.length - 1;
    const target = (total * (runs.length + 1)) / parts - (weights[index + 1] ?? 0) / 2;
    const balanced = reached >= target && left <= partsLeft * maxSize;

    if (left === 0 || !(run.length >= maxSize || balanced || left <= partsLeft)) return;

    runs.push(run);
    run = [];
  });

  if (run.length > 0) runs.push(run);

  return runs;
}

export class PageTranslationService extends ViewStateSource {
  private readonly queue = new TranslationQueue();
  private readonly blocks = new Map<string, Block>();
  private readonly ranks = new Map<string, ProximityRank>();
  private readonly positions = new Map<string, number>();
  private readonly reported = new Set<string>();
  private readonly settled = new Set<string>();
  private readonly refused = new Set<string>();
  private readonly menusToFinish = new Set<string>();
  private readonly plain = new Set<string>();
  private readonly detected = new Map<string, LanguageCode>();
  private readonly pump: RequestPump<Block>;
  private readonly passages = new Passages();
  private session: Session | undefined;
  private opening: Promise<Result<void, ProviderError>> | undefined;
  private pageView: SurfaceView = "original";
  private refreshing = new Set<string>();
  private refreshScan = false;
  private firstRequestPending = true;
  private nextPosition = 0;
  private target: LanguageCode;
  private menusAsked = false;
  private paired = false;
  private lastSorting: Promise<unknown> = Promise.resolve();
  private stopWatching = (): void => undefined;

  public constructor(private readonly deps: PageTranslationDeps) {
    super();
    this.target = deps.target;
    this.pump = new RequestPump<Block>(
      {
        canPump: () => this.canPump(),
        take: (free, concurrency) => this.takeNext(free, concurrency),
        run: (batch, scope) => this.process(batch, scope),
        leftOut: () => this.nearLeftOut(),
        requeue: (batch) => this.requeue(batch),
        keyOf: (block) => block.id.value,
        drained: (failure) => this.afterDrain(failure),
      },
      { capacity: deps.capacity, maxConcurrency: deps.maxConcurrency, pause: deps.pause },
    );
  }

  public async toggle(): Promise<void> {
    const kind = this.views.current().kind;

    if (kind === "translating" || kind === "translated") return this.showOriginal();

    if (this.session === undefined) return this.start();

    if (kind === "error" && this.pageView === "translated") return this.resume();

    this.passages.clear();
    this.pageView = "translated";
    this.deps.surface.show("translated");
    this.resume();
  }

  public async retry(): Promise<void> {
    const { kind } = this.views.current();

    if (kind === "error" && this.pageView === "original") {
      this.retryPassages();

      return;
    }

    if (kind === "error") return this.toggle();

    if (kind !== "translated") return;

    for (const key of this.leftOriginal()) {
      this.reopen(key);
      this.pump.forgive(key);
    }

    this.resume();
  }

  public async translateMenus(): Promise<void> {
    this.menusAsked = true;

    if (!this.views.isShowingTranslation()) return this.toggle();

    this.resume();
  }

  public leavesTextOut(): boolean {
    return [...this.blocks.values()].some(
      (block) => !this.plain.has(block.id.value) && this.isLeftOut(block),
    );
  }

  public async retranslate(): Promise<void> {
    this.refreshing = new Set(this.blocks.keys());
    this.refreshScan = this.session === undefined;

    if (this.session === undefined) return this.start();

    this.restart();
  }

  public retarget(target: LanguageCode): void {
    if (target.value === this.target.value) return;

    this.target = target;
    this.sortPlain(this.blocks.values());
    this.outdate();
    this.pairSurface();
  }

  public pair(paired: boolean): void {
    if (paired === this.paired) return;

    this.paired = paired;
    this.pairSurface();
  }

  public outdate(): void {
    if (this.opening === undefined) return;

    this.revertTranslations();

    if (this.pageView === "translated") this.restart();
    else this.restartPassages();
  }

  public close(): void {
    this.stopWatching();
    this.showOriginal();
  }

  public async openPage(): Promise<void> {
    const opened = await this.open();

    if (opened.isFailure) this.views.set({ kind: "error", error: opened.getError() });
  }

  public followPassages(listener: PassagesListener): () => void {
    return this.passages.follow(listener);
  }

  public togglePassage(id: BlockId): void {
    const key = id.value;

    if (!this.blocks.has(key) || this.plain.has(key)) return;

    if (this.passages.isAsked(key) && this.views.current().kind !== "error") {
      this.giveUpPassage(key);

      return;
    }

    if (this.settled.has(key) && !this.refused.has(key)) this.flipPassage(id);
    else this.askPassage(id);
  }

  public whenIdle(): Promise<void> {
    return this.pump.whenIdle();
  }

  private pairSurface(): void {
    this.deps.surface.pair(this.paired ? Option.some(this.target) : Option.none());
  }

  private async start(): Promise<void> {
    this.passages.clear();
    this.pageView = "translated";
    this.views.set({ kind: "translating" });

    const opened = await this.open();

    if (opened.isFailure) {
      this.views.set({ kind: "error", error: opened.getError() });

      return;
    }

    this.schedule();
  }

  private open(): Promise<Result<void, ProviderError>> {
    this.opening ??= this.readPage();

    return this.opening;
  }

  private async readPage(): Promise<Result<void, ProviderError>> {
    const brief = this.deps.surface.readBrief();
    const source = await this.sourceLanguage(brief);

    if (source.isFailure) {
      this.opening = undefined;

      return Result.fail(source.getError());
    }

    this.session = { brief, source: Promise.resolve(source.getValue()) };

    const scanned = this.deps.surface.scan();

    if (this.refreshScan)
      for (const scannedBlock of scanned) this.refreshing.add(scannedBlock.id.value);

    this.refreshScan = false;
    this.addBlocks(scanned);
    this.stopWatching = this.deps.surface.watch({
      onBlocks: (blocks) => {
        this.followNavigation();
        this.addBlocks(blocks);
        this.schedule();
      },
      onProximity: (id, rank) => {
        this.updateProximity(id.value, rank);
        this.schedule();
      },
      onDetached: (ids) => {
        for (const id of ids) this.leave(id);
        this.schedule();
      },
    });

    return Result.ok();
  }

  private viewOf(key: string): SurfaceView {
    return this.passages.viewOf(key) ?? this.pageView;
  }

  private flipPassage(id: BlockId): void {
    const view = this.viewOf(id.value) === "translated" ? "original" : "translated";

    this.passages.show(id.value, view);
    this.deps.surface.showPassage(id, view);

    if (this.views.current().kind === "original" && !this.passages.holdsTranslation())
      this.views.set({ kind: "original" });
  }

  private askPassage(id: BlockId): void {
    this.reopen(id.value);
    this.pump.forgive(id.value);

    if (this.pageView === "original") this.passages.show(id.value, "translated");

    this.passages.ask(id);

    if (this.views.current().kind === "error") this.leaveError();

    this.schedule();
  }

  private leaveError(): void {
    if (this.pageView === "translated") this.resume();
    else this.views.set({ kind: "original" });
  }

  private giveUpPassage(key: string): void {
    if (this.pageView === "translated") return;

    this.passages.forget(key);
    this.pump.abortWhere((keys) => keys.every((other) => other === key));
  }

  private retryPassages(): void {
    const waiting = this.passages.waiting();

    this.views.set({ kind: "original" });

    for (const id of waiting) this.askPassage(id);
  }

  private missedPassages(): string[] {
    return this.passages
      .waiting()
      .map(({ value }) => value)
      .filter((key) => this.isLeftOriginal(key));
  }

  private restartPassages(): void {
    const waiting = this.passages.waiting().filter(({ value }) => !this.plain.has(value));

    this.startOver();

    if (this.views.current().kind === "error") this.leaveError();

    for (const id of waiting) this.askPassage(id);
  }

  private revertTranslations(): void {
    for (const key of this.settled) {
      const block = this.blocks.get(key);

      if (block !== undefined) this.deps.surface.revert(block.id);
    }
  }

  private sourceLanguage(brief: PageBrief): Promise<Result<Option<LanguageCode>, ProviderError>> {
    return settle(
      sourceLanguageOf(brief, this.deps.detector).then((language) => Result.ok(language)),
    );
  }

  private followNavigation(): void {
    const current = this.session;
    const brief = this.deps.surface.readBrief();

    if (current === undefined || briefSignature(brief) === briefSignature(current.brief)) return;

    if (addressOf(brief) !== addressOf(current.brief)) this.menusAsked = false;

    const source = this.sourceLanguage(brief).then((detected) => detected.unwrapOr(Option.none()));

    this.session = { brief, source };
  }

  private startOver(): void {
    this.pump.cancelAll();
    this.firstRequestPending = true;
    this.passages.clear();
    this.deps.surface.show("original");
    this.settled.clear();
    this.refused.clear();
    this.menusToFinish.clear();
  }

  private restart(): void {
    this.startOver();
    this.pageView = "translated";
    this.enqueuePending();
    this.views.set({ kind: "translating" });
    this.schedule();
  }

  private showOriginal(): void {
    this.pump.cancelAll();
    this.passages.clear();
    this.pageView = "original";
    this.deps.surface.show("original");
    this.views.set({ kind: "original" });
  }

  private resume(): void {
    this.enqueuePending();
    this.views.set(
      this.isComplete()
        ? translatedView(this.leftOriginal().length)
        : translatingView(this.progress()),
    );
    this.schedule();
  }

  private isComplete(): boolean {
    if (this.pump.isPumping() || this.queue.size() > 0) return false;

    return [...this.blocks].every(
      ([key, block]) => this.reported.has(key) || this.isLeftOut(block),
    );
  }

  private nearLeftOut(): Block[] {
    if (!this.views.isShowingTranslation())
      return this.askedBlocks().filter(({ id }) => this.isSetAside(id.value));

    if (this.queue.size() > 0) return [];

    return [...this.ranks]
      .filter(([key]) => this.isSetAside(key))
      .sort(([, left], [, right]) => left - right)
      .flatMap(([key]) => this.blocks.get(key) ?? []);
  }

  private leftOriginal(): string[] {
    return [...this.blocks.keys()].filter((key) => this.isLeftOriginal(key));
  }

  private progress(): TranslationProgress {
    const inReach = [...this.ranks.keys()].filter((key) => this.isWanted(key));

    return { done: this.settled.size, total: new Set([...this.settled, ...inReach]).size };
  }

  private isWanted(key: string): boolean {
    const block = this.blocks.get(key);

    return block !== undefined && !this.isLeftOut(block);
  }

  private isLeftOut(block: Block): boolean {
    return this.translatedRole(block).isNone();
  }

  private translatedRole({ id, role }: Block): Option<TranslatedRole> {
    if (this.plain.has(id.value)) return Option.none();

    if (role !== "never") return Option.some(role);

    return this.menusAsked ? Option.some("menu") : Option.none();
  }

  private isLeftOriginal(key: string): boolean {
    return this.refused.has(key) || this.isSetAside(key);
  }

  private isSetAside(key: string): boolean {
    return !this.settled.has(key) && this.pump.gaveUpOn(key);
  }

  private reopen(key: string): void {
    this.settled.delete(key);
    this.refused.delete(key);
  }

  private sortPlain(blocks: Iterable<Block>): void {
    for (const block of blocks) {
      if (!this.isPlain(block)) {
        this.plain.delete(block.id.value);
        continue;
      }

      this.plain.add(block.id.value);
      this.queue.drop(block.id);
    }
  }

  private addBlocks(blocks: Block[]): void {
    this.sortPlain(blocks);

    for (const block of blocks) {
      const key = block.id.value;

      this.blocks.set(key, block);
      this.positions.set(key, this.positions.get(key) ?? this.nextPosition++);
      this.reopen(key);
      this.pump.forgive(key);
      this.enqueueIfPending(key);
    }
  }

  private forget(key: string): void {
    this.blocks.delete(key);
    this.ranks.delete(key);
    this.positions.delete(key);
    this.plain.delete(key);
    this.detected.delete(key);
    this.reported.delete(key);
    this.menusToFinish.delete(key);
    this.passages.forget(key);
    this.reopen(key);
    this.refreshing.delete(key);
  }

  private leave(id: BlockId): void {
    this.queue.drop(id);
    this.forget(id.value);
    this.pump.forgive(id.value);
    this.cancelIfFar(id.value);
  }

  private updateProximity(key: string, rank: Option<ProximityRank>): void {
    const block = this.blocks.get(key);

    this.reported.add(key);

    if (rank.isNone()) {
      this.ranks.delete(key);

      if (block !== undefined) this.queue.drop(block.id);

      this.cancelIfFar(key);

      return;
    }

    this.ranks.set(key, rank.unwrap());
    this.enqueueIfPending(key);
  }

  private cancelIfFar(key: string): void {
    this.pump.abortWhere(
      (keys) => keys.includes(key) && !keys.some((other) => this.isWatched(other)),
    );
  }

  private isWatched(key: string): boolean {
    return this.ranks.has(key) || this.passages.isAsked(key);
  }

  private enqueuePending(): void {
    for (const key of this.ranks.keys()) this.enqueueIfPending(key);
  }

  private requeue(batch: Block[]): void {
    for (const block of batch) this.enqueue(block.id.value);
  }

  private enqueueIfPending(key: string): void {
    if (this.pump.isInFlight(key)) return;

    this.enqueue(key);
  }

  private enqueue(key: string): void {
    const block = this.blocks.get(key);
    const rank = this.ranks.get(key);

    if (block === undefined || rank === undefined) return;

    if (this.settled.has(key) || this.pump.gaveUpOn(key)) return;

    const role = this.translatedRole(block);

    if (role.isNone()) return;

    this.queue.enqueue(block.id, rank, role.unwrap(), this.positions.get(key) ?? 0);
  }

  private canPump(): boolean {
    if (this.session === undefined) return false;

    if (this.views.isShowingTranslation()) return true;

    return this.views.current().kind === "original" && this.passages.waiting().length > 0;
  }

  private schedule(): void {
    if (this.views.isShowingTranslation() && this.queue.holds(VISIBLE_MAIN_TEXT))
      this.keepMenusRunning(
        this.pump.makeRoom((keys) => keys.every((key) => this.givesPlace(key))),
      );

    this.pump.schedule();
  }

  private givesPlace(key: string): boolean {
    if (this.passages.isAsked(key)) return false;

    return !this.isVisibleText(key) && !this.menusToFinish.has(key);
  }

  private keepMenusRunning(keys: string[]): void {
    for (const key of keys) {
      const block = this.blocks.get(key);

      if (block !== undefined && this.isMenu(block)) this.menusToFinish.add(key);
    }
  }

  private afterDrain(failure: Option<ProviderError>): void {
    if (failure.isSome()) {
      this.fail(failure.unwrap());

      return;
    }

    const missed = this.missedPassages();

    if (missed.length > 0 && this.pageView === "original") {
      this.fail(untranslatable());

      return;
    }

    for (const key of missed) this.passages.answer(key);

    if (this.queue.size() > 0) {
      this.schedule();

      return;
    }

    if (this.isComplete()) this.views.complete(this.leftOriginal().length);
  }

  private fail(error: ProviderError): void {
    this.passages.rest();
    this.views.set({ kind: "error", error });
  }

  private askedBlocks(): Block[] {
    return this.passages.waiting().flatMap(({ value }) => this.blocks.get(value) ?? []);
  }

  private takeAsked(free: number): Block[][] {
    const next = this.askedBlocks()
      .filter(({ id: { value } }) => !this.pump.isInFlight(value) && !this.isLeftOriginal(value))
      .slice(0, free);

    for (const { id } of next) this.queue.drop(id);

    return next.map((block) => [block]);
  }

  private takeNext(free: number, concurrency: number): Block[][] {
    const asked = this.takeAsked(free);

    if (asked.length > 0 || !this.views.isShowingTranslation()) return asked;

    return this.takeIds(free, concurrency).map((ids) =>
      ids.flatMap((id) => this.blocks.get(id.value) ?? []),
    );
  }

  private takeIds(free: number, concurrency: number): BlockId[][] {
    const step = this.queue.nextStep().filter((next) => this.mayStart(next));

    if (step.isNone()) return [];

    const next = step.unwrap();
    const first = this.takeFirst(next);

    if (first.length > 0) return [first];

    const max = Math.max(1, this.deps.maxSegmentsPerRequest);

    if (next.rank > 0 || next.role === "menu") return [this.queue.take(max, next)];

    const parts = Math.min(free, concurrency);

    return balancedRuns(this.queue.take(parts * max, next), parts, max, (id) => {
      const block = this.blocks.get(id.value);

      return block === undefined ? 0 : toMarkup(block.nodes).length;
    });
  }

  private takeFirst(step: QueueStep): BlockId[] {
    if (!this.firstRequestPending) return [];

    const { maxSegmentsPerRequest, firstRequestSegments } = this.deps;
    const size = Math.max(1, Math.min(maxSegmentsPerRequest, firstRequestSegments));

    this.firstRequestPending = false;

    if (this.deps.capacity.concurrency().isSome()) this.pump.lead();

    return this.queue.takeFirst(size, step, (id) => this.measure(id));
  }

  private mayStart({ role, rank }: QueueStep): boolean {
    return (role === "main" && rank === 0) || !this.isVisibleMainTextInFlight();
  }

  private isVisibleMainTextInFlight(): boolean {
    return [...this.ranks].some(
      ([key, rank]) =>
        rank === 0 && this.pump.isInFlight(key) && this.blocks.get(key)?.role === "main",
    );
  }

  private isMenu({ role }: Block): boolean {
    return role === "menu" || role === "never";
  }

  private isVisibleText(key: string): boolean {
    const block = this.blocks.get(key);

    return block !== undefined && this.ranks.get(key) === 0 && !this.isMenu(block);
  }

  private measure(id: BlockId): TextMeasure {
    const nodes = this.blocks.get(id.value)?.nodes ?? [];

    return { letters: letterCount(nodes), length: textSlots(nodes).join("").trim().length };
  }

  private async process(batch: Block[], scope: RequestScope): Promise<Result<void, ProviderError>> {
    const session = this.session;

    if (session === undefined) return Result.ok();

    const shown: Shown = { whole: new Map(), drafts: new Map() };
    const plan = await settle(this.translateBatch(batch, session, scope, shown));
    const stale = !this.pump.isCurrent(scope) || scope.signal.aborted;

    if (!stale && plan.isSuccess) this.apply(plan.getValue());
    else this.takeBack(shown);

    return plan.map(() => undefined);
  }

  private takeBack({ whole, drafts }: Shown): void {
    for (const block of [...whole.values(), ...drafts.values()]) this.deps.surface.revert(block.id);
  }

  private apply(plan: BatchPlan): void {
    for (const { id } of this.stillOnPage(plan.settled)) {
      this.settled.add(id.value);
      this.refreshing.delete(id.value);
    }

    for (const { id } of this.stillOnPage(plan.refused)) this.refused.add(id.value);

    for (const translation of plan.translations) this.commit(translation);

    for (const { id } of plan.settled)
      if (!this.refused.has(id.value)) this.passages.answer(id.value);

    this.views.advance(this.progress());
  }

  private stillOnPage(blocks: Block[]): Block[] {
    return blocks.filter(({ id }) => this.blocks.has(id.value));
  }

  private commit(translation: BlockTranslation): void {
    const committed = this.deps.surface.commit(translation);

    if (committed.isFailure) this.forget(translation.blockId.value);
  }

  private draft(block: Block, draft: SegmentDraft, { drafts }: Shown): void {
    if (draft.status === "withdrawn") {
      if (drafts.delete(draft.id)) this.deps.surface.revert(block.id);

      return;
    }

    const nodes = nodesOf(draft.markup);

    if (nodes.isNone() || !this.isInSight(block.id.value)) return;

    drafts.set(draft.id, block);
    this.deps.surface.draft({ blockId: block.id, kind: "structured", nodes: nodes.unwrap() });
  }

  private isInSight(key: string): boolean {
    return this.ranks.get(key) === 0 || this.passages.isAsked(key);
  }

  private preview(block: Block, outcome: SegmentOutcome, { whole, drafts }: Shown): void {
    const nodes = structuredNodes(outcome);
    const wasDrafted = drafts.delete(outcome.id);

    if (nodes.isSome()) {
      whole.set(outcome.id, block);
      this.commit({ blockId: block.id, kind: "structured", nodes: nodes.unwrap() });

      return;
    }

    if (whole.delete(outcome.id) || wasDrafted) this.deps.surface.revert(block.id);
  }

  private async translateBatch(
    batch: Block[],
    session: Session,
    scope: RequestScope,
    shown: Shown,
  ): Promise<Result<BatchPlan, ProviderError>> {
    const sendable = await this.inTurn(this.withoutTargetLanguage(batch));

    if (sendable.length === 0) {
      return Result.ok({ translations: [], settled: batch, refused: [] });
    }

    const policy = this.policyFor(batch);
    const structured = await this.request(
      sendable.map((block, index) => ({ id: `${index}`, markup: toMarkup(block.nodes), block })),
      session,
      policy,
      {
        signal: scope.signal,
        onOutcome: (outcome) => {
          const block = sendable[Number(outcome.id)];

          if (!this.pump.isCurrent(scope) || block === undefined) return;

          if (outcome.status === "translated") {
            this.pump.release(scope);
            this.keepMenusRunning(batch.map(({ id }) => id.value));
          }

          this.preview(block, outcome, shown);
        },
        onDraft: (draft) => {
          const block = sendable[Number(draft.id)];

          if (!this.pump.isCurrent(scope) || block === undefined) return;

          this.draft(block, draft, shown);
          this.keepMenusRunning([...shown.drafts.values()].map(({ id }) => id.value));
        },
      },
    );

    if (structured.isFailure) return Result.fail(structured.getError());

    const translations: BlockTranslation[] = [];
    const fallback: Block[] = [];
    const tooLong = new Set<Block>();

    sendable.forEach((block, index) => {
      if (shown.whole.has(`${index}`)) return;

      const outcome = structured.getValue().get(`${index}`);
      const nodes = structuredNodes(outcome);

      if (nodes.isNone()) {
        fallback.push(block);

        if (isTooLong(outcome)) tooLong.add(block);

        return;
      }

      translations.push({ blockId: block.id, kind: "structured", nodes: nodes.unwrap() });
    });

    const near = fallback.filter((block) => this.isWatched(block.id.value));
    const far = new Set(fallback.filter((block) => !near.includes(block)));
    const slotted = await this.translateSlots(
      near.filter((block) => tooLong.has(block) && wasSentWithMarkup(block)),
      session,
      policy,
      scope.signal,
    );

    return slotted.map((slotTranslations) => {
      const repaired = new Set(slotTranslations.map(({ blockId }) => blockId.value));

      return {
        translations: [...translations, ...slotTranslations],
        settled: batch.filter((block) => !far.has(block)),
        refused: near.filter((block) => !repaired.has(block.id.value)),
      };
    });
  }

  private async translateSlots(
    blocks: Block[],
    session: Session,
    policy: CachePolicy,
    signal: AbortSignal,
  ): Promise<Result<BlockTranslation[], ProviderError>> {
    const slots = blocks.map((block) => textSlots(block.nodes));
    const segments = blocks.flatMap((block, blockIndex) =>
      (slots[blockIndex] ?? []).flatMap((slot, slotIndex) =>
        this.isPlainText(slot)
          ? []
          : [
              {
                id: `${blockIndex}.${slotIndex}`,
                markup: toMarkup([{ kind: "text", text: slot }]),
                block,
              },
            ],
      ),
    );
    const outcomes: Outcomes = new Map();

    for (const chunk of chunks(segments, this.deps.maxSegmentsPerRequest)) {
      const result = await this.request(chunk, session, policy, { signal });

      if (result.isFailure) return Result.fail(result.getError());

      for (const [id, outcome] of result.getValue()) outcomes.set(id, outcome);
    }

    return Result.ok(
      blocks.flatMap((block, blockIndex): BlockTranslation[] => {
        const texts = (slots[blockIndex] ?? []).map((slot, slotIndex) => {
          if (this.isPlainText(slot)) return Option.some(slot);

          return plainText(outcomes.get(`${blockIndex}.${slotIndex}`));
        });

        if (texts.some((translated) => translated.isNone())) return [];

        const fitted = fitSlots(
          slots[blockIndex] ?? [],
          texts.map((translated) => translated.unwrap()),
        );

        return [{ blockId: block.id, kind: "text-slots", texts: fitted }];
      }),
    );
  }

  private inTurn<T>(sorting: Promise<T>): Promise<T> {
    const turn = this.lastSorting.then(() => sorting);

    this.lastSorting = turn.catch(() => undefined);

    return turn;
  }

  private async withoutTargetLanguage(batch: Block[]): Promise<Block[]> {
    const skips = await Promise.all(batch.map((block) => this.isInTargetLanguage(block)));

    return batch.filter((_, index) => skips[index] !== true);
  }

  private async isInTargetLanguage(block: Block): Promise<boolean> {
    if (isTooShortToDetect(contentLength(block))) return false;

    const detected = await this.deps.detector.detect(textSlots(block.nodes).join(""));

    if (detected.isSome()) this.detected.set(block.id.value, detected.unwrap());
    else this.detected.delete(block.id.value);

    return this.isIn(block, detected);
  }

  private isIn(block: Block, detected: Option<LanguageCode>): boolean {
    return shouldSkipBlock({
      declared: block.language,
      detected,
      target: this.target,
      charCount: contentLength(block),
    });
  }

  private isPlainText(text: string): boolean {
    return hasNothingToTranslate([text], this.target);
  }

  private isPlain(block: Block): boolean {
    if (hasNothingToTranslate(textSlots(block.nodes), this.target)) return true;

    return isTooShortToDetect(contentLength(block)) && this.isIn(block, Option.none());
  }

  private policyFor(batch: Block[]): CachePolicy {
    return batch.some((block) => this.refreshing.has(block.id.value)) ? "refresh" : "use";
  }

  private async request(
    segments: BlockSegment[],
    session: Session,
    cachePolicy: CachePolicy,
    options: BatchTranslateOptions,
  ): Promise<Result<Outcomes, ProviderError>> {
    const page = await session.source;
    const outcomes: Outcomes = new Map();
    const byLanguage = Map.groupBy(segments, ({ block }) =>
      this.languageOf(block, page)
        .map(({ value }) => value)
        .unwrapOr(""),
    );

    for (const [first, ...others] of byLanguage.values()) {
      if (first === undefined) continue;

      const alike = [first, ...others];
      const result = await this.deps.translator.translate(
        {
          segments: alike.map(({ id, markup }) => ({ id, markup })),
          source: this.languageOf(first.block, page),
          target: this.target,
          brief: session.brief,
          cachePolicy,
          surroundings: this.surroundingsOf(alike),
        },
        options,
      );

      if (result.isFailure) return Result.fail(result.getError());

      for (const outcome of result.getValue()) outcomes.set(outcome.id, outcome);
    }

    return Result.ok(outcomes);
  }

  private languageOf(block: Block, page: Option<LanguageCode>): Option<LanguageCode> {
    const foreign = foreignLanguageOf({
      declared: block.language,
      detected: Option.fromNullable(this.detected.get(block.id.value)),
      page,
      charCount: contentLength(block),
    });

    return foreign.isSome() ? foreign : page;
  }

  private surroundingsOf(segments: BlockSegment[]): Surroundings | undefined {
    const [first] = segments;

    if (first?.block.role !== "main") return undefined;

    if (!needsSurroundings(segments.map(({ markup }) => markup))) return undefined;

    return this.deps.surface.readSurroundings(first.block.id);
  }
}
