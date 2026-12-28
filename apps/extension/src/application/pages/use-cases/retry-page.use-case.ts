import type { PageRequests } from "../services/page-requests";
import type { PageVisit } from "../sessions/page-visit";

export class RetryPageUseCase {
  public constructor(
    private readonly visit: PageVisit,
    private readonly requests: PageRequests,
  ) {}

  public execute(): Promise<void> {
    this.visit.ask();

    return this.requests.retry();
  }
}
