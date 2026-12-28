import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { Autostart } from "../../domain/playback/autostart.aggregate";
import type { CaptionSurface } from "../ports/caption-surface";
import type { TrackTranslation } from "../sessions/track-translation";

export class FollowCaptionsOffUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly autostart: Autostart,
    private readonly translation: TrackTranslation,
    private readonly surface: CaptionSurface,
    private readonly events: EventPublisher,
  ) {}

  public execute(): void {
    const byUser = this.autostart.isOn(this.surface.videoId());

    this.translation.turnOff({ byUser, restoreCaptions: false });
    this.events.publish(this.captions.pullDomainEvents());
  }
}
