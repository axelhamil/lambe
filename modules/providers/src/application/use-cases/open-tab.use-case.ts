import type { ModelLeases } from "../../domain/model-lease/model-leases.aggregate";
import type { LeaseReview } from "../services/lease-review";

export class OpenTabUseCase {
  public constructor(
    private readonly leases: ModelLeases,
    private readonly review: LeaseReview,
  ) {}

  public execute(): void {
    this.leases.openTab();
    this.review.start();
  }
}
