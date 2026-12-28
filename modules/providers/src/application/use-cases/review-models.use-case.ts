import type { LeaseReview } from "../services/lease-review";

export class ReviewModelsUseCase {
  public constructor(private readonly review: LeaseReview) {}

  public execute(): void {
    this.review.start();
  }
}
