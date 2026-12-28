import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { BlockRequests } from "../sessions/block-requests";

export class ForgetDetachedBlocksUseCase {
  public constructor(private readonly requests: BlockRequests) {}

  public execute(ids: BlockId[]): void {
    for (const id of ids) this.requests.remove(id);

    this.requests.schedule();
  }
}
