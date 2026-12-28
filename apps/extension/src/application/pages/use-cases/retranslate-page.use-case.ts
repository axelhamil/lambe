import type { PageRequests } from "../services/page-requests";

export class RetranslatePageUseCase {
  public constructor(private readonly requests: PageRequests) {}

  public execute(): Promise<void> {
    return this.requests.withConsent(() => this.requests.translate((page) => page.retranslate()));
  }
}
