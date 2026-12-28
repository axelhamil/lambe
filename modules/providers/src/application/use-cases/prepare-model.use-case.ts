import { Result } from "@lambe/kernel/result";
import type { ModelMemory } from "@lambe/translation/application/ports/model-memory";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import { type LeaseTarget, leaseKey } from "../../domain/model-lease/model-lease";
import {
  type ModelLeases,
  RELEASE_AFTER_MS,
  SETTLE_MS,
} from "../../domain/model-lease/model-leases.aggregate";
import type { LeaseClock, MemoryOf } from "../ports/model-memories";
import type { LeaseReview } from "../services/lease-review";
import type { LeaseWork } from "../sessions/lease-work";
import type { ModelLoads } from "../sessions/model-loads";

export interface PrepareModelDeps extends LeaseClock {
  leases: ModelLeases;
  loads: ModelLoads;
  work: LeaseWork;
  review: LeaseReview;
  memoryOf: MemoryOf;
}

export class PrepareModelUseCase {
  public constructor(private readonly deps: PrepareModelDeps) {}

  public execute(target: LeaseTarget, contextTokens: number): Promise<Result<void, ProviderError>> {
    return this.deps.loads.share(leaseKey(target), () =>
      this.loadIfAbsent(target, contextTokens).catch(
        (cause: unknown): Result<void, ProviderError> => {
          this.deps.work.report(cause);

          return Result.ok();
        },
      ),
    );
  }

  private async loadIfAbsent(
    target: LeaseTarget,
    contextTokens: number,
  ): Promise<Result<void, ProviderError>> {
    const { leases, work, memoryOf, now } = this.deps;
    const memory = memoryOf(target);

    if (memory.isNone() || !(await this.isAbsent(target, memory.unwrap()))) return Result.ok();

    await this.oldModelGone();

    const kept = await memory.unwrap().keepLoadedFor(RELEASE_AFTER_MS, contextTokens);

    if (kept.isFailure) {
      work.report(kept.getError());

      return kept;
    }

    const loadedAt = now();

    work.enqueue(() => {
      leases.noteLoad(target, contextTokens, loadedAt);

      return work.save();
    });

    return Result.ok();
  }

  private async oldModelGone(): Promise<void> {
    const { review, work, pause } = this.deps;

    review.start();
    await Promise.race([work.whenIdle(), pause(SETTLE_MS)]);
  }

  private async isAbsent(target: LeaseTarget, memory: ModelMemory): Promise<boolean> {
    const { leases, work, now } = this.deps;

    if (leases.isSurelyLoaded(target, now())) return false;

    const loaded = await memory.loadedModel();

    if (loaded.isFailure) work.report(loaded.getError());

    return loaded.isSuccess && loaded.getValue().isNone();
  }
}
