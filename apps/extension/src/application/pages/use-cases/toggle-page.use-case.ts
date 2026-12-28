import type { PageRequests } from "../services/page-requests";

export class TogglePageUseCase {
  public constructor(private readonly requests: PageRequests) {}

  public execute(): Promise<void> {
    return this.requests.withConsent(() => this.requests.toggle());
  }
}
