import { Option } from "@lambe/kernel/option";
import type { RequestPump } from "@lambe/translation/application/dispatch/request-pump";
import {
  type QueueStep,
  type TextMeasure,
  TranslationQueue,
  VISIBLE_MAIN_TEXT,
} from "@lambe/translation/domain/dispatch/translation-queue";
import type { Block } from "@lambe/translation/domain/text/block";
import { letterCount } from "@lambe/translation/domain/text/block-translation";
import { toMarkup } from "@lambe/translation/domain/text/markup";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { contentLength } from "../../domain/block/block-language";
import { balancedRuns } from "../../domain/dispatch/balanced-runs";
import type { PageBlocks } from "./page-blocks";

export interface RequestSizes {
  maxSegmentsPerRequest: number;
  firstRequestSegments: number;
}

type SentRequests = Pick<RequestPump<Block>, "isInFlight" | "gaveUpOn">;

export class BlockDispatch {
  private readonly queue = new TranslationQueue();
  private readonly maxSize: number;
  private readonly firstSize: number;
  private firstRequestPending = true;

  public constructor(
    private readonly blocks: PageBlocks,
    private readonly sent: SentRequests,
    { maxSegmentsPerRequest, firstRequestSegments }: RequestSizes,
  ) {
    this.maxSize = Math.max(1, maxSegmentsPerRequest);
    this.firstSize = Math.max(1, Math.min(maxSegmentsPerRequest, firstRequestSegments));
  }

  public startOver(): void {
    this.firstRequestPending = true;
  }

  public enqueue(key: string): void {
    if (this.blocks.isSettled(key) || this.sent.gaveUpOn(key)) return;

    const place = this.blocks.placeInQueue(key);

    if (place.isNone()) return;

    const { id, rank, role, position } = place.unwrap();

    this.queue.enqueue(id, rank, role, position);
  }

  public enqueueIfIdle(key: string): void {
    if (!this.sent.isInFlight(key)) this.enqueue(key);
  }

  public enqueueNear(): void {
    for (const key of this.blocks.nearKeys()) this.enqueueIfIdle(key);
  }

  public drop(id: BlockId): void {
    this.queue.drop(id);
  }

  public isEmpty(): boolean {
    return this.queue.size() === 0;
  }

  public holdsMainTextOnScreen(): boolean {
    return this.queue.holds(VISIBLE_MAIN_TEXT);
  }

  public givesPlace(key: string): boolean {
    return !this.blocks.isTextOnScreen(key) && !this.blocks.isMenuToFinish(key);
  }

  public takeFirst(): Option<Block[]> {
    if (!this.firstRequestPending) return Option.none();

    return this.nextStep().map((step) => {
      this.firstRequestPending = false;

      return this.blocksOf(this.queue.takeFirst(this.firstSize, step, (id) => this.measure(id)));
    });
  }

  public take(free: number, concurrency: number): Block[][] {
    return this.nextStep()
      .map((step) =>
        step.rank > 0 || step.role === "menu"
          ? [this.takeFrom(step, this.maxSize)]
          : this.takeInParallel(step, Math.min(free, concurrency)),
      )
      .unwrapOr([]);
  }

  private takeInParallel(step: QueueStep, parts: number): Block[][] {
    return balancedRuns(
      this.takeFrom(step, parts * this.maxSize),
      { parts, maxSize: this.maxSize },
      ({ nodes }) => toMarkup(nodes).length,
    );
  }

  private takeFrom(step: QueueStep, max: number): Block[] {
    return this.blocksOf(this.queue.take(max, step));
  }

  private nextStep(): Option<QueueStep> {
    return this.queue.nextStep().filter((step) => this.mayStart(step));
  }

  private mayStart({ role, rank }: QueueStep): boolean {
    if (role === VISIBLE_MAIN_TEXT.role && rank === VISIBLE_MAIN_TEXT.rank) return true;

    return !this.blocks.mainTextOnScreen().some((key) => this.sent.isInFlight(key));
  }

  private blocksOf(ids: BlockId[]): Block[] {
    return this.blocks.among(ids.map(({ value }) => value));
  }

  private measure(id: BlockId): TextMeasure {
    const [block] = this.blocksOf([id]);

    if (block === undefined) return { letters: 0, length: 0 };

    return { letters: letterCount(block.nodes), length: contentLength(block) };
  }
}
