import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import { type ProviderError, providerError } from "../../domain/contract/provider-error";
import { LAST_CHANCE_DELAY_MS } from "../../domain/dispatch/failure-policy";
import type { ProviderCapacity } from "../ports/provider-capacity";
import { FailureLedger } from "./failure-ledger";
import { type Pause, timerPause } from "./pause";

export interface RequestScope {
  epoch: number;
  signal: AbortSignal;
}

export interface PumpWork<Unit> {
  canPump(): boolean;
  take(free: number, concurrency: number): Unit[][];
  run(units: Unit[], scope: RequestScope): Promise<Result<void, ProviderError>>;
  leftOut(): Unit[];
  requeue(units: Unit[], scope: RequestScope): void;
  keyOf(unit: Unit): string;
  drained(failure: Option<ProviderError>): void;
}

export interface RequestPumpDeps {
  capacity: ProviderCapacity;
  maxConcurrency: number;
  pause?: Pause;
}

const REQUESTS_AHEAD = 1;

function unreachable(cause: unknown): ProviderError {
  const detail = cause instanceof Error ? cause.message : String(cause);

  return providerError("PROVIDER_UNREACHABLE", `The translation port failed: ${detail}`);
}

export function settle<T>(
  pending: Promise<Result<T, ProviderError>>,
): Promise<Result<T, ProviderError>> {
  return pending.catch((cause: unknown) => Result.fail(unreachable(cause)));
}

function workerDisconnected(): ProviderError {
  return providerError(
    "PROVIDER_UNREACHABLE",
    "The extension worker disconnected twice in a row. Toggle the translation to try again.",
  );
}

function stopError(error: ProviderError): ProviderError {
  return error.code === "REQUEST_CANCELLED" ? workerDisconnected() : error;
}

function aborted(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    signal.addEventListener("abort", () => resolve(), { once: true });
  });
}

export class RequestPump<Unit> {
  private readonly inFlight = new Map<string, AbortController>();
  private readonly controllers = new Set<AbortController>();
  private readonly pausing = new Set<AbortController>();
  private readonly failures = new FailureLedger();
  private readonly pause: Pause;
  private epoch = 0;
  private leading = false;
  private leader: AbortSignal | undefined;
  private failure: Option<ProviderError> = Option.none();
  private lull: AbortController | undefined;
  private pumping = false;
  private wake: () => void = () => undefined;
  private drained: Promise<void> = Promise.resolve();

  public constructor(
    private readonly work: PumpWork<Unit>,
    private readonly deps: RequestPumpDeps,
  ) {
    this.pause = deps.pause ?? timerPause;
  }

  public schedule(): void {
    if (this.pumping) {
      this.wake();

      return;
    }

    if (!this.work.canPump()) return;

    this.pumping = true;
    this.drained = this.pump();
  }

  public cancelAll(): void {
    this.epoch += 1;
    this.failures.reset();
    this.failure = Option.none();
    this.endLead();

    for (const controller of this.controllers) controller.abort();

    this.controllers.clear();
  }

  public abortWhere(stale: (keys: string[]) => boolean): string[] {
    const requests = new Map<AbortController, string[]>();

    for (const [key, controller] of this.inFlight) {
      requests.set(controller, [...(requests.get(controller) ?? []), key]);
    }

    return [...requests].flatMap(([controller, keys]) => {
      if (!stale(keys)) return [];

      controller.abort();

      return keys;
    });
  }

  public makeRoom(yields: (keys: string[]) => boolean): string[] {
    if (new Set(this.inFlight.values()).size < this.concurrency()) return [];

    return this.abortWhere(yields);
  }

  public isInFlight(key: string): boolean {
    return this.inFlight.has(key);
  }

  public gaveUpOn(key: string): boolean {
    return this.failures.gaveUpOn(key);
  }

  public forgive(key: string): void {
    this.failures.forgive(key);
  }

  public hasStopped(): boolean {
    return this.failure.isSome();
  }

  public isPumping(): boolean {
    return this.pumping;
  }

  public isCurrent(scope: RequestScope): boolean {
    return scope.epoch === this.epoch;
  }

  public lead(): void {
    this.leading = true;
  }

  public release(scope: RequestScope): void {
    if (!this.leading || scope.signal !== this.leader) return;

    this.endLead();
    this.wake();
  }

  public async whenIdle(): Promise<void> {
    let current: Promise<void>;

    do {
      current = this.drained;
      await current;
    } while (current !== this.drained);
  }

  private async pump(): Promise<void> {
    const failure = await this.drain().catch((cause: unknown) => Option.some(unreachable(cause)));

    this.pumping = false;

    if (failure.isSome()) this.failures.reset();

    this.work.drained(failure);
  }

  private async drain(): Promise<Option<ProviderError>> {
    await Promise.resolve();

    const lanes = new Set<Promise<void>>();

    this.failure = Option.none();

    for (;;) {
      const free = this.leading ? 0 : this.laneCount() - lanes.size;
      const requests = this.nextRequests(free);
      const lull = requests.length === 0 && lanes.size === 0 && this.awaitsLastChances();
      const work = lull
        ? [this.waitForLastChances()]
        : requests.map((units) => this.process(units));

      for (const running of work) {
        const lane = running.then(() => {
          lanes.delete(lane);
        });

        lanes.add(lane);
      }

      if (work.length > 0) continue;

      if (lanes.size === 0) return this.failure;

      await Promise.race([
        ...lanes,
        new Promise<void>((resolve) => {
          this.wake = resolve;
        }),
      ]);
    }
  }

  private nextRequests(free: number): Unit[][] {
    if (this.failure.isSome() || !this.work.canPump() || free <= 0) return [];

    const queued = this.work.take(free, this.concurrency());

    return queued.length > 0 ? queued : this.lastChances(free);
  }

  private lastChances(free: number): Unit[][] {
    return this.work
      .leftOut()
      .filter((unit) => this.deservesLastChance(this.work.keyOf(unit)))
      .slice(0, free)
      .map((unit) => [unit]);
  }

  private awaitsLastChances(): boolean {
    if (this.failure.isSome() || !this.work.canPump()) return false;

    return this.work
      .leftOut()
      .some((unit) => this.failures.awaitsLastChance(this.work.keyOf(unit)));
  }

  private async waitForLastChances(): Promise<void> {
    const controller = new AbortController();

    this.controllers.add(controller);
    this.lull = controller;
    await this.pause(LAST_CHANCE_DELAY_MS, controller.signal);
    this.lull = undefined;
    this.controllers.delete(controller);

    if (!controller.signal.aborted) this.failures.grantLastChances();
  }

  private succeed(): void {
    this.failures.succeed();
    this.lull?.abort();
  }

  private deservesLastChance(key: string): boolean {
    return !this.isInFlight(key) && this.failures.deservesLastChance(key);
  }

  private laneCount(): number {
    return this.concurrency() + REQUESTS_AHEAD;
  }

  private concurrency(): number {
    return Math.max(1, this.deps.capacity.concurrency().unwrapOr(this.deps.maxConcurrency));
  }

  private async process(units: Unit[]): Promise<void> {
    const controller = new AbortController();
    const scope = { epoch: this.epoch, signal: controller.signal };
    const incident = this.failures.currentIncident();
    const keys = units.map((unit) => this.work.keyOf(unit));

    this.controllers.add(controller);

    if (this.leading && this.leader === undefined) this.leader = controller.signal;

    for (const key of keys) this.inFlight.set(key, controller);

    const result = await settle(this.work.run(units, scope));

    if (scope.signal === this.leader) this.endLead();

    if (this.isLive(scope) && result.isSuccess) this.succeed();

    if (this.isLive(scope) && result.isFailure && this.failure.isNone())
      await this.recover(result.getError(), keys, controller, incident);

    this.controllers.delete(controller);

    for (const key of keys) this.inFlight.delete(key);

    this.work.requeue(units, scope);
  }

  private async recover(
    error: ProviderError,
    keys: string[],
    controller: AbortController,
    incident: number,
  ): Promise<void> {
    const verdict = this.failures.record(error, keys, incident);

    if (verdict === "stop") {
      this.stop(error);

      return;
    }

    const delayMs = this.failures.delayMs(error);

    this.wake();

    if (verdict === "wait") return this.rest(delayMs, controller);

    await Promise.race([this.waitOutIncident(delayMs), aborted(controller.signal)]);
  }

  private async waitOutIncident(delayMs: number): Promise<void> {
    const controller = new AbortController();

    this.controllers.add(controller);
    await this.rest(delayMs, controller);
    this.controllers.delete(controller);

    if (!controller.signal.aborted) this.failures.endIncident();
  }

  private async rest(delayMs: number, controller: AbortController): Promise<void> {
    this.pausing.add(controller);
    await this.pause(delayMs, controller.signal);
    this.pausing.delete(controller);
  }

  private stop(error: ProviderError): void {
    this.failure = Option.some(stopError(error));
    this.lull?.abort();

    for (const controller of this.pausing) controller.abort();
  }

  private isLive(scope: RequestScope): boolean {
    return this.isCurrent(scope) && !scope.signal.aborted;
  }

  private endLead(): void {
    this.leading = false;
    this.leader = undefined;
  }
}
