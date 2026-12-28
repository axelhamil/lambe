import type { Block } from "@lambe/translation/domain/text/block";
import type { BlockRequests } from "../sessions/block-requests";
import type { PageBlocks } from "../sessions/page-blocks";
import type { PageVisits } from "../sessions/page-visits";

export class TranslateFoundBlocksUseCase {
  public constructor(
    private readonly visits: PageVisits,
    private readonly blocks: PageBlocks,
    private readonly requests: BlockRequests,
  ) {}

  public execute(found: Block[]): void {
    const { leftAddress } = this.visits.followNavigation();

    if (leftAddress) this.blocks.leaveMenusOut();

    this.requests.add(found);
    this.requests.schedule();
  }
}
