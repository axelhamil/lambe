import type { SelectionRequests } from "../ports/selection-requests";

export class RetrySelectionUseCase {
  public constructor(private readonly requests: Pick<SelectionRequests, "retry">) {}

  public async execute(): Promise<void> {
    await this.requests.retry();
  }
}
