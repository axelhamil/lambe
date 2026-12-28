import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { TrackTranslation } from "../sessions/track-translation";

export class CloseCaptionsUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly translation: TrackTranslation,
    private readonly events: EventPublisher,
  ) {}

  public execute(): void {
    this.translation.turnOff({ byUser: false, restoreCaptions: true });
    this.events.publish(this.captions.pullDomainEvents());
  }
}
