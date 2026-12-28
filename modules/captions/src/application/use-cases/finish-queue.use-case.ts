import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { Option } from "@lambe/kernel/option";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { CaptionFeed } from "../sessions/caption-feed";
import type { TrackTranslation } from "../sessions/track-translation";

export class FinishQueueUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly translation: TrackTranslation,
    private readonly feed: CaptionFeed,
    private readonly events: EventPublisher,
  ) {}

  public execute(failure: Option<ProviderError>): void {
    if (failure.isSome()) this.fail(failure.unwrap());
    else if (!this.translation.goOn()) this.complete();

    this.events.publish(this.captions.pullDomainEvents());
  }

  private fail(error: ProviderError): void {
    this.captions.fail(error);
    this.feed.tellState();
  }

  private complete(): void {
    this.captions.complete();
    this.feed.tellState();
    this.translation.settle();
  }
}
