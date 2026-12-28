import type { Option } from "@lambe/kernel/option";
import type { ProximityRank } from "@lambe/translation/domain/dispatch/translation-queue";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { BlockRequests } from "../sessions/block-requests";

export class FollowBlockProximityUseCase {
  public constructor(private readonly requests: BlockRequests) {}

  public execute(id: BlockId, rank: Option<ProximityRank>): void {
    this.requests.locate(id, rank);
    this.requests.schedule();
  }
}
