import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { Option } from "@lambe/kernel/option";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { BlockRequests } from "../sessions/block-requests";

export interface SettlePageTranslationInput {
  failure: Option<ProviderError>;
}

export class SettlePageTranslationUseCase {
  public constructor(
    private readonly page: PageTranslation,
    private readonly requests: BlockRequests,
    private readonly events: EventPublisher,
  ) {}

  public execute({ failure }: SettlePageTranslationInput): void {
    if (failure.isSome()) this.page.fail(failure.unwrap());
    else this.page.missPassages(this.missedPassages());

    const hasMoreToSend = this.requests.hasQueued();

    if (!hasMoreToSend) this.page.complete(this.requests.standing());

    this.events.publish(this.page.pullDomainEvents());

    if (hasMoreToSend) this.requests.schedule();
  }

  private missedPassages(): BlockId[] {
    return this.page.waitingPassages().filter(({ value }) => this.requests.isLeftOriginal(value));
  }
}
