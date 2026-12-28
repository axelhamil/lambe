import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { BatchTranslateOptions } from "@lambe/translation/application/ports/batch-translator";
import type { SegmentOutcome, SegmentRequest } from "@lambe/translation/domain/contract/segment";
import { markupOf, type PieceReading } from "../../domain/answer/piece-reading";
import type { Piece, PieceResult } from "../../domain/piece/piece";
import { joinedMarkup, type PiecePlan, rewrapped } from "../../domain/piece/piece-plan";
import { type Repair, repairOf } from "../../domain/repair/piece-repair";
import { isWhole } from "../../domain/repair/sentence-reading";
import type { SegmentGroup } from "../../domain/segment/segment-group";
import {
  type GroupResult,
  outcomeOf,
  translatedOutcome,
  unansweredOutcome,
} from "../../domain/segment/segment-outcome";
import type { SegmentCache } from "./segment-cache";

type BatchListeners = Pick<BatchTranslateOptions, "onOutcome" | "onDraft">;

export class BatchAssembly {
  private readonly plans = new Map<SegmentGroup, PiecePlan>();
  private readonly translated = new Map<Piece, string>();
  private readonly previews = new Map<Piece, string>();
  private readonly previewed = new Map<SegmentGroup, string>();
  private readonly drafts = new Map<SegmentGroup, string>();
  private readonly settled = new Map<SegmentGroup, GroupResult>();
  private readonly uncached = new Set<SegmentGroup>();
  private readonly repairs: Repair[] = [];
  private readonly writes: Promise<void>[] = [];

  public constructor(
    private readonly cache: SegmentCache,
    private readonly listeners: BatchListeners,
  ) {}

  public plan(group: SegmentGroup, plan: PiecePlan): void {
    this.plans.set(group, plan);
  }

  public leaveUncached(group: SegmentGroup): void {
    this.uncached.add(group);
  }

  public isSettled(group: SegmentGroup): boolean {
    return this.settled.has(group);
  }

  public settle(group: SegmentGroup, result: GroupResult): void {
    if (this.isSettled(group)) return;

    this.settled.set(group, result);
    this.save(group, result);

    const previewed = this.previewed.get(group);
    const isShownAlready =
      previewed !== undefined && result.isSuccess && result.getValue().markup === previewed;

    if (isShownAlready) return;

    for (const id of group.ids) this.listeners.onOutcome?.(outcomeOf(id, group, result));
  }

  public receive(piece: Piece, reading: PieceReading): void {
    const repair = repairOf(piece, reading);

    if (repair.isNone()) {
      this.record(piece, markupOf(reading));

      return;
    }

    this.repairs.push(repair.unwrap());

    if (reading.isSuccess && isWhole(reading.getValue()))
      this.preview(piece, markupOf(reading).getValue());
  }

  public record(piece: Piece, result: PieceResult): void {
    const { group } = piece;

    if (this.isSettled(group)) return;

    if (result.isFailure) {
      this.settle(group, Result.fail(result.getError()));

      return;
    }

    this.translated.set(piece, result.getValue());

    const joined = this.joined(group, (member) => this.translated.get(member));

    if (joined.isNone()) return;

    this.settle(
      group,
      joined.unwrap().map((markup) => ({ markup, fromCache: false })),
    );
  }

  public preview(piece: Piece, written: string): void {
    const { group } = piece;

    if (this.isShown(group)) return;

    this.previews.set(piece, written);

    const joined = this.joined(
      group,
      (member) => this.translated.get(member) ?? this.previews.get(member),
    );

    if (joined.isNone() || joined.unwrap().isFailure) return;

    const markup = joined.unwrap().getValue();

    this.previewed.set(group, markup);

    for (const id of group.ids)
      this.listeners.onOutcome?.(translatedOutcome(id, group, markup, false));
  }

  public draft({ group }: Piece, written: string): void {
    const plan = this.plans.get(group);

    if (this.isShown(group) || plan?.pieces.length !== 1) return;

    const markup = rewrapped(plan.shell, written).unwrapOr("");

    if (markup === "" || this.drafts.get(group) === markup) return;

    this.drafts.set(group, markup);

    for (const id of group.ids) this.listeners.onDraft?.({ id, status: "written", markup });
  }

  public withdraw({ group }: Piece): void {
    if (this.isShown(group) || !this.drafts.delete(group)) return;

    for (const id of group.ids) this.listeners.onDraft?.({ id, status: "withdrawn" });
  }

  public takeRepairs(): Repair[] {
    return this.repairs.splice(0).filter(({ piece }) => !this.isSettled(piece.group));
  }

  public outcomes(groups: SegmentGroup[], segments: SegmentRequest[]): SegmentOutcome[] {
    const byId = new Map(groups.flatMap((group) => group.ids.map((id) => [id, group])));

    return segments.map(({ id }) => {
      const group = byId.get(id);
      const result = group && this.settled.get(group);

      return group && result ? outcomeOf(id, group, result) : unansweredOutcome(id);
    });
  }

  public async flushed(): Promise<void> {
    await Promise.all(this.writes);
  }

  private save(group: SegmentGroup, result: GroupResult): void {
    if (result.isFailure || this.uncached.has(group)) return;

    const { markup, fromCache } = result.getValue();

    if (!fromCache) this.writes.push(this.cache.write(group, markup));
  }

  private isShown(group: SegmentGroup): boolean {
    return this.isSettled(group) || this.previewed.has(group);
  }

  private joined(
    group: SegmentGroup,
    writtenFor: (piece: Piece) => string | undefined,
  ): Option<PieceResult> {
    const plan = this.plans.get(group);

    if (plan === undefined) return Option.none();

    const written = plan.pieces.flatMap((piece) => writtenFor(piece) ?? []);

    if (written.length < plan.pieces.length) return Option.none();

    return Option.some(joinedMarkup(plan, written));
  }
}
