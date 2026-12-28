import { dotVisible } from "../page-rules";
import type { PageDot } from "../ports/page-dot";
import type { PageRequests } from "../services/page-requests";
import type { PageVisit } from "../sessions/page-visit";

export interface ActivatePageDeps {
  visit: PageVisit;
  requests: PageRequests;
  dot: Promise<PageDot>;
}

export class ActivatePageUseCase {
  public constructor(private readonly deps: ActivatePageDeps) {}

  public async execute(): Promise<void> {
    this.deps.visit.ask();
    await Promise.all([this.deps.requests.toggle(), this.showDot()]);
  }

  private async showDot(): Promise<void> {
    const dot = await this.deps.dot;
    const rules = this.deps.visit.rules().toUndefined();

    if (rules === undefined) return;

    dot.show(dotVisible(rules, true));
    dot.refresh();
  }
}
