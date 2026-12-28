import type { Block } from "@lambe/translation/domain/text/block";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { BlockRequests } from "../sessions/block-requests";
import type { PageVisits } from "../sessions/page-visits";

export class TranslateFoundBlocksUseCase {
  public constructor(
    private readonly page: PageTranslation,
    private readonly visits: PageVisits,
    private readonly requests: BlockRequests,
  ) {}

  public execute(found: Block[]): void {
    const { leftAddress } = this.visits.followNavigation();

    if (leftAddress) this.page.leaveAddress();

    this.requests.add(found);
    this.requests.schedule();
  }
}
