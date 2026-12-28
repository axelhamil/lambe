import type { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { DebugLog } from "@lambe/translation/application/ports/debug-log";
import {
  type LoadedModel,
  MODEL_KEEP_ALIVE_MS,
  type ModelMemory,
} from "@lambe/translation/application/ports/model-memory";
import type { RuntimePort } from "@lambe/translation/application/ports/runtime-port";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import {
  type LeaseStore,
  type LeaseTarget,
  leaseKey,
  type ModelLease,
} from "../../domain/model-lease";

export interface ModelKeeperDeps {
  leases: LeaseStore;
  memoryOf(target: LeaseTarget): Option<ModelMemory>;
  currentTarget(): Promise<LeaseTarget>;
  pause(ms: number): Promise<void>;
  now(): number;
  log: DebugLog;
}

export const RELEASE_AFTER_MS = 60_000;

const SETTLE_MS = 1000;

const CLOCK_TOLERANCE_MS = 2000;

const UNLOADING_SOON_MS = 5000;

export class ModelKeeper {
  private readonly leases = new Map<string, ModelLease>();
  private readonly jobs = new Map<string, number>();
  private readonly loading = new Map<string, Promise<Result<void, ProviderError>>>();
  private tabs = 0;
  private restored = false;
  private work: Promise<void> = Promise.resolve();

  public constructor(private readonly deps: ModelKeeperDeps) {}

  public follow(port: Pick<RuntimePort, "onDisconnect">): void {
    this.tabs += 1;
    port.onDisconnect.addListener(() => {
      this.tabs -= 1;
      this.review();
    });
    this.review();
  }

  public prepare(target: LeaseTarget, contextTokens: number): Promise<Result<void, ProviderError>> {
    const key = leaseKey(target);
    const running = this.loading.get(key);

    if (running) return running;

    const loading = this.loadIfAbsent(target, contextTokens)
      .catch((cause: unknown): Result<void, ProviderError> => {
        this.report(cause);

        return Result.ok();
      })
      .finally(() => this.loading.delete(key));

    this.loading.set(key, loading);

    return loading;
  }

  public async during<T>(target: LeaseTarget, job: () => Promise<T>): Promise<T> {
    const key = leaseKey(target);

    this.jobs.set(key, this.jobsOn(key) + 1);

    try {
      return await job();
    } finally {
      this.jobs.set(key, this.jobsOn(key) - 1);
      this.review();
    }
  }

  public used(target: LeaseTarget, contextTokens: number, answered: boolean): void {
    const usedAt = this.deps.now();

    this.enqueue(async () => {
      const knownUntil = this.leases.get(leaseKey(target))?.expiresAt ?? 0;

      if (!answered && knownUntil <= usedAt) return;

      await this.keep({
        target,
        contextTokens,
        released: false,
        expiresAt: Math.max(knownUntil, usedAt + MODEL_KEEP_ALIVE_MS),
      });
    });
  }

  public review(): void {
    this.enqueue(async () => {
      if (this.leases.size === 0) return;

      const current = leaseKey(await this.deps.currentTarget());

      for (const lease of [...this.leases.values()]) await this.reviewLease(lease, current);
    });
  }

  public async whenIdle(): Promise<void> {
    await this.work;
  }

  private async loadIfAbsent(
    target: LeaseTarget,
    contextTokens: number,
  ): Promise<Result<void, ProviderError>> {
    const memory = this.deps.memoryOf(target);

    if (memory.isNone() || !(await this.isAbsent(target, memory.unwrap()))) return Result.ok();

    await this.oldModelGone();

    const kept = await memory.unwrap().keepLoadedFor(RELEASE_AFTER_MS, contextTokens);

    if (kept.isFailure) {
      this.report(kept.getError());

      return kept;
    }

    const expiresAt = this.deps.now() + RELEASE_AFTER_MS;

    this.enqueue(() => this.keep({ target, contextTokens, released: true, expiresAt }));

    return Result.ok();
  }

  private async oldModelGone(): Promise<void> {
    this.review();
    await Promise.race([this.whenIdle(), this.deps.pause(SETTLE_MS)]);
  }

  private async isAbsent(target: LeaseTarget, memory: ModelMemory): Promise<boolean> {
    const knownUntil = this.leases.get(leaseKey(target))?.expiresAt ?? 0;

    if (knownUntil >= this.deps.now() + UNLOADING_SOON_MS) return false;

    const loaded = await memory.loadedModel();

    if (loaded.isFailure) this.report(loaded.getError());

    return loaded.isSuccess && loaded.getValue().isNone();
  }

  private enqueue(step: () => Promise<void>): void {
    this.work = this.work
      .then(() => this.restore())
      .then(step)
      .catch((cause: unknown) => this.report(cause));
  }

  private async restore(): Promise<void> {
    if (this.restored) return;

    this.restored = true;

    for (const lease of await this.deps.leases.load()) {
      this.leases.set(leaseKey(lease.target), lease);
    }
  }

  private async reviewLease(lease: ModelLease, current: string): Promise<void> {
    if (lease.expiresAt <= this.deps.now()) return this.drop(lease);

    const stayMs = this.stayMs(lease, current);
    const stillWanted = (): boolean => this.stayMs(lease, current) === stayMs;

    if (stayMs === (lease.released ? RELEASE_AFTER_MS : MODEL_KEEP_ALIVE_MS)) return;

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

    if (loaded.isFailure) return this.report(loaded.getError());

    if (
      loaded
        .getValue()
        .filter((model) => this.isOurs(lease, model))
        .isNone()
    )
      return this.drop(lease);

    if (!stillWanted()) return;

    const kept = await memory.unwrap().keepLoadedFor(stayMs, lease.contextTokens);

    if (kept.isFailure) return this.report(kept.getError());

    if (stayMs === 0) return this.drop(lease);

    await this.keep({
      ...lease,
      released: stayMs === RELEASE_AFTER_MS,
      expiresAt: this.deps.now() + stayMs,
    });
  }

  private isOurs(lease: ModelLease, { expiresAt, contextTokens }: LoadedModel): boolean {
    return (
      contextTokens.unwrapOr(lease.contextTokens) === lease.contextTokens &&
      expiresAt <= lease.expiresAt + CLOCK_TOLERANCE_MS &&
      expiresAt >= this.deps.now() + UNLOADING_SOON_MS
    );
  }

  private stayMs({ target }: ModelLease, current: string): number {
    const key = leaseKey(target);

    if (this.jobsOn(key) > 0) return MODEL_KEEP_ALIVE_MS;

    if (key !== current) return 0;

    return this.tabs > 0 ? MODEL_KEEP_ALIVE_MS : RELEASE_AFTER_MS;
  }

  private jobsOn(key: string): number {
    return this.jobs.get(key) ?? 0;
  }

  private async keep(lease: ModelLease): Promise<void> {
    const { kind, baseUrl, model, timeoutMs } = lease.target;

    this.leases.set(leaseKey(lease.target), {
      ...lease,
      target: { kind, baseUrl, model, timeoutMs },
    });
    await this.save();
  }

  private async drop(lease: ModelLease): Promise<void> {
    this.leases.delete(leaseKey(lease.target));
    await this.save();
  }

  private save(): Promise<void> {
    return this.deps.leases.save([...this.leases.values()]);
  }

  private report(cause: unknown): void {
    this.deps.log.debug("Lambë: the model memory was left as is", cause);
  }
}
