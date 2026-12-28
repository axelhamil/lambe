import type { LeaseTarget, ModelLease } from "../../domain/model-lease/model-lease";
import {
  type ModelLeases,
  RELEASE_AFTER_MS,
  SETTLE_MS,
} from "../../domain/model-lease/model-leases.aggregate";
import type { LeaseClock, MemoryOf } from "../ports/model-memories";
import type { LeaseWork } from "../sessions/lease-work";

export interface LeaseReviewDeps extends LeaseClock {
  memoryOf: MemoryOf;
  currentTarget(): Promise<LeaseTarget>;
}

export class LeaseReview {
  public constructor(
    private readonly leases: ModelLeases,
    private readonly work: LeaseWork,
    private readonly deps: LeaseReviewDeps,
  ) {}

  public start(): void {
    this.work.enqueue(async () => {
      if (this.leases.all().length === 0) return;

      const current = await this.deps.currentTarget();

      for (const lease of this.leases.all()) await this.review(lease, current);
    });
  }

  private async review(lease: ModelLease, current: LeaseTarget): Promise<void> {
    if (lease.expiresAt <= this.deps.now()) return this.drop(lease);

    const stayMs = this.leases.stayMs(lease, current);
    const stillWanted = (): boolean => this.leases.stayMs(lease, current) === stayMs;

    if (this.leases.alreadyStays(lease, stayMs)) return;

    if (stayMs === RELEASE_AFTER_MS) await this.deps.pause(SETTLE_MS);

    if (stillWanted()) await this.reschedule(lease, stayMs, stillWanted);
  }

  private async reschedule(
    lease: ModelLease,
    stayMs: number,
    stillWanted: () => boolean,
  ): Promise<void> {
    const memory = this.deps.memoryOf(lease.target);

    if (memory.isNone()) return this.drop(lease);

    const loaded = await memory.unwrap().loadedModel();

    if (loaded.isFailure) return this.work.report(loaded.getError());

    const ours = loaded
      .getValue()
      .filter((model) => this.leases.isOurs(lease, model, this.deps.now()));

    if (ours.isNone()) return this.drop(lease);

    if (!stillWanted()) return;

    const kept = await memory.unwrap().keepLoadedFor(stayMs, lease.contextTokens);

    if (kept.isFailure) return this.work.report(kept.getError());

    if (stayMs === 0) return this.drop(lease);

    this.leases.noteStay(lease, stayMs, this.deps.now());
    await this.work.save();
  }

  private async drop(lease: ModelLease): Promise<void> {
    this.leases.drop(lease);
    await this.work.save();
  }
}
