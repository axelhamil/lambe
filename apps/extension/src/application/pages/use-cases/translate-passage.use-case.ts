import type { PagePoint, ShownPage } from "../ports/shown-page";
import type { PageRequests } from "../services/page-requests";

export class TranslatePassageUseCase {
  public constructor(
    private readonly requests: PageRequests,
    private readonly shown: Promise<ShownPage>,
  ) {}

  public execute(point: PagePoint): Promise<void> {
    return this.requests.withConsent(() => this.translateAt(point));
  }

  private async translateAt(point: PagePoint): Promise<void> {
    const page = await this.shown;

    await page.open();

    const passage = page.passageAt(point).toUndefined();

    if (passage === undefined) return;

    page.warmUp();
    page.togglePassage(passage);
  }
}
