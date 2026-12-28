import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { TrackAcquisition } from "../services/track-acquisition";
import type { TrackWait } from "../sessions/track-wait";

export class FollowAdUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly acquisition: TrackAcquisition,
    private readonly wait: TrackWait,
    private readonly events: EventPublisher,
  ) {}

  public execute({ showing }: { showing: boolean }): void {
    if (!this.captions.isAwaitingTrack()) return;

    if (showing) this.wait.cancel();
    else this.acquisition.askAgain();

    this.events.publish(this.captions.pullDomainEvents());
  }
}
