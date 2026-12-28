import type { ModelLeases, ModelUse } from "../../domain/model-lease/model-leases.aggregate";
import type { LeaseClock } from "../ports/model-memories";
import type { LeaseWork } from "../sessions/lease-work";

export class NoteModelUseUseCase {
  public constructor(
    private readonly leases: ModelLeases,
    private readonly work: LeaseWork,
    private readonly clock: Pick<LeaseClock, "now">,
  ) {}

  public execute(use: ModelUse): void {
    const usedAt = this.clock.now();

    this.work.enqueue(async () => {
      if (this.leases.noteUse(use, usedAt)) await this.work.save();
    });
  }
}
