import type { DebugLog } from "@lambe/translation/application/ports/debug-log";
import type { ModelLeases } from "../../domain/model-lease/model-leases.aggregate";
import type { LeaseStore } from "../ports/lease-store";

export class LeaseWork {
  private restored = false;
  private work: Promise<void> = Promise.resolve();

  public constructor(
    private readonly leases: ModelLeases,
    private readonly store: LeaseStore,
    private readonly log: DebugLog,
  ) {}

  public enqueue(step: () => Promise<void>): void {
    this.work = this.work
      .then(() => this.restore())
      .then(step)
      .catch((cause: unknown) => this.report(cause));
  }

  public async whenIdle(): Promise<void> {
    await this.work;
  }

  public save(): Promise<void> {
    return this.store.save(this.leases.all());
  }

  public report(cause: unknown): void {
    this.log.debug("Lambë: the model memory was left as is", cause);
  }

  private async restore(): Promise<void> {
    if (this.restored) return;

    this.restored = true;
    this.leases.restore(await this.store.load());
  }
}
