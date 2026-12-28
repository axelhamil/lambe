import type { ModelLeases } from "../../domain/model-lease/model-leases.aggregate";
import type { LeaseReview } from "../services/lease-review";

export class CloseTabUseCase {
  public constructor(
    private readonly leases: ModelLeases,
    private readonly review: LeaseReview,
  ) {}

  public execute(): void {
    this.leases.closeTab();
    this.review.start();
  }
}
