import type { LeaseTarget } from "../../domain/model-lease/model-lease";
import type { ModelLeases } from "../../domain/model-lease/model-leases.aggregate";
import type { LeaseReview } from "../services/lease-review";

export class RunOnModelUseCase {
  public constructor(
    private readonly leases: ModelLeases,
    private readonly review: LeaseReview,
  ) {}

  public async execute<T>(target: LeaseTarget, job: () => Promise<T>): Promise<T> {
    this.leases.startJob(target);

    try {
      return await job();
    } finally {
      this.leases.endJob(target);
      this.review.start();
    }
  }
}
