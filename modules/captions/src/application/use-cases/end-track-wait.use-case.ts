import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { TrackAcquisition } from "../services/track-acquisition";
import type { TrackWait } from "../sessions/track-wait";

export class EndTrackWaitUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly acquisition: TrackAcquisition,
    private readonly wait: TrackWait,
    private readonly events: EventPublisher,
  ) {}

  public execute(): void {
    if (this.wait.isRetrying() || !this.wait.wasSilentBefore()) this.acquisition.askAgain();
    else this.acquisition.giveUp();

    this.events.publish(this.captions.pullDomainEvents());
  }
}
