import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { BlockRequests } from "../sessions/block-requests";

export class ForgetDetachedBlocksUseCase {
  public constructor(
    private readonly page: PageTranslation,
    private readonly requests: BlockRequests,
    private readonly events: EventPublisher,
  ) {}

  public execute(ids: BlockId[]): void {
    for (const id of ids) {
      this.page.forgetPassage(id.value);
      this.requests.remove(id);
    }

    this.events.publish(this.page.pullDomainEvents());
    this.requests.schedule();
  }
}
