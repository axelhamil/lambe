import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { CaptionSurface } from "../ports/caption-surface";
import type { TrackAcquisition } from "../services/track-acquisition";
import type { TrackTranslation } from "../sessions/track-translation";

export class ToggleCaptionsUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly acquisition: TrackAcquisition,
    private readonly translation: TrackTranslation,
    private readonly surface: CaptionSurface,
    private readonly events: EventPublisher,
  ) {}

  public execute(): void {
    if (this.captions.isOn()) this.translation.turnOff({ byUser: true, restoreCaptions: true });
    else this.turnOn();

    this.events.publish(this.captions.pullDomainEvents());
  }

  private turnOn(): void {
    this.captions.turnOn("user");
    this.acquisition.begin(this.surface.videoId(), () => this.surface.loadCaptions());
  }
}
