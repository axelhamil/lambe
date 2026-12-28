import type { Option } from "@lambe/kernel/option";
import { MODEL_KEEP_ALIVE_MS } from "@lambe/translation/domain/contract/model-keep-alive";
import { type LeaseTarget, leaseKey, type ModelLease } from "./model-lease";

export interface ModelUse {
  target: LeaseTarget;
  contextTokens: number;
  answered: boolean;
}

interface ModelInMemory {
  expiresAt: number;
  contextTokens: Option<number>;
}

export const RELEASE_AFTER_MS = 60_000;

export const SETTLE_MS = 1000;

const CLOCK_TOLERANCE_MS = 2000;

const UNLOADING_SOON_MS = 5000;

export class ModelLeases {
  private readonly leases = new Map<string, ModelLease>();
  private readonly jobs = new Map<string, number>();
  private tabs = 0;

  public all(): ModelLease[] {
    return [...this.leases.values()];
  }

  public restore(leases: ModelLease[]): void {
    for (const lease of leases) this.leases.set(leaseKey(lease.target), lease);
  }

  public openTab(): void {
    this.tabs += 1;
  }

  public closeTab(): void {
    this.tabs -= 1;
  }

  public startJob(target: LeaseTarget): void {
    this.jobs.set(leaseKey(target), this.jobsOn(target) + 1);
  }

  public endJob(target: LeaseTarget): void {
    this.jobs.set(leaseKey(target), this.jobsOn(target) - 1);
  }

  public noteLoad(target: LeaseTarget, contextTokens: number, now: number): void {
    this.keep({ target, contextTokens, released: true, expiresAt: now + RELEASE_AFTER_MS });
  }

  public noteUse({ target, contextTokens, answered }: ModelUse, usedAt: number): boolean {
    const knownUntil = this.knownUntil(target);

    if (!answered && knownUntil <= usedAt) return false;

    const expiresAt = Math.max(knownUntil, usedAt + MODEL_KEEP_ALIVE_MS);

    this.keep({ target, contextTokens, released: false, expiresAt });

    return true;
  }

  public noteStay(lease: ModelLease, stayMs: number, now: number): void {
    this.keep({ ...lease, released: stayMs === RELEASE_AFTER_MS, expiresAt: now + stayMs });
  }

  public drop({ target }: ModelLease): void {
    this.leases.delete(leaseKey(target));
  }

  public isSurelyLoaded(target: LeaseTarget, now: number): boolean {
    return this.knownUntil(target) >= now + UNLOADING_SOON_MS;
  }

  public isOurs(lease: ModelLease, loaded: ModelInMemory, now: number): boolean {
    return (
      loaded.contextTokens.unwrapOr(lease.contextTokens) === lease.contextTokens &&
      loaded.expiresAt <= lease.expiresAt + CLOCK_TOLERANCE_MS &&
      loaded.expiresAt >= now + UNLOADING_SOON_MS
    );
  }

  public stayMs({ target }: ModelLease, current: LeaseTarget): number {
    if (this.jobsOn(target) > 0) return MODEL_KEEP_ALIVE_MS;

    if (leaseKey(target) !== leaseKey(current)) return 0;

    return this.tabs > 0 ? MODEL_KEEP_ALIVE_MS : RELEASE_AFTER_MS;
  }

  public alreadyStays({ released }: ModelLease, stayMs: number): boolean {
    return stayMs === (released ? RELEASE_AFTER_MS : MODEL_KEEP_ALIVE_MS);
  }

  private keep(lease: ModelLease): void {
    const { kind, baseUrl, model, timeoutMs } = lease.target;

    this.leases.set(leaseKey(lease.target), {
      ...lease,
      target: { kind, baseUrl, model, timeoutMs },
    });
  }

  private knownUntil(target: LeaseTarget): number {
    return this.leases.get(leaseKey(target))?.expiresAt ?? 0;
  }

  private jobsOn(target: LeaseTarget): number {
    return this.jobs.get(leaseKey(target)) ?? 0;
  }
}
