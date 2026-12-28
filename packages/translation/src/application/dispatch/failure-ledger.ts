import type { ProviderError } from "../../domain/contract/provider-error";
import {
  countsAsAttempt,
  endsLastChances,
  hasLastChance,
  isExhausted,
  isLasting,
  retryDelayMs,
  shouldStop,
} from "../../domain/dispatch/failure-policy";

export type FailureVerdict = "stop" | "wait" | "open-incident";

export class FailureLedger {
  private readonly attempts = new Map<string, number>();
  private readonly lastChances = new Set<string>();
  private streak: ProviderError[] = [];
  private incident = 0;
  private incidentOpen = false;

  public currentIncident(): number {
    return this.incident;
  }

  public succeed(): void {
    this.streak = [];
    this.grantLastChances();
  }

  public grantLastChances(): void {
    for (const [key, attempts] of this.attempts)
      if (hasLastChance(attempts)) this.lastChances.add(key);
  }

  public record(error: ProviderError, keys: string[], startedIn: number): FailureVerdict {
    if (keys.every((key) => this.gaveUpOn(key))) return this.recordLastChance(error, keys);

    if (countsAsAttempt(error)) this.countAttempt(keys);

    const opensIncident = !this.incidentOpen && startedIn === this.incident;

    if (opensIncident || isLasting(error)) this.streak.push(error);

    if (shouldStop(this.streak)) return "stop";

    if (!opensIncident) return "wait";

    this.incidentOpen = true;

    return "open-incident";
  }

  public endIncident(): void {
    this.incident += 1;
    this.incidentOpen = false;
  }

  public delayMs(error: ProviderError): number {
    return retryDelayMs(error, this.streak.length);
  }

  public gaveUpOn(key: string): boolean {
    return isExhausted(this.attempts.get(key) ?? 0);
  }

  public awaitsLastChance(key: string): boolean {
    return !this.lastChances.has(key) && hasLastChance(this.attempts.get(key) ?? 0);
  }

  public deservesLastChance(key: string): boolean {
    return this.lastChances.has(key) && hasLastChance(this.attempts.get(key) ?? 0);
  }

  public forgive(key: string): void {
    this.attempts.delete(key);
    this.lastChances.delete(key);
  }

  public reset(): void {
    this.attempts.clear();
    this.lastChances.clear();
    this.streak = [];
    this.endIncident();
  }

  private recordLastChance(error: ProviderError, keys: string[]): FailureVerdict {
    this.countAttempt(keys);

    return endsLastChances(error) ? "stop" : "wait";
  }

  private countAttempt(keys: string[]): void {
    for (const key of keys) this.attempts.set(key, (this.attempts.get(key) ?? 0) + 1);
  }
}
