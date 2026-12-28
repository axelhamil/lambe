import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { CaptionTrack } from "../../domain/sentence/caption-track";
import type { CaptionSurface } from "../ports/caption-surface";
import type { TrackTranslation } from "../sessions/track-translation";

export class ReceiveCaptionTrackUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly translation: TrackTranslation,
    private readonly surface: CaptionSurface,
    private readonly events: EventPublisher,
  ) {}

  public execute(track: CaptionTrack): void {
    this.captions.remember(track);

    if (!this.captions.isOn() || this.isOpen(track) || this.surface.isLive()) return;

    this.translation.start(track);
    this.events.publish(this.captions.pullDomainEvents());
  }

  private isOpen(track: CaptionTrack): boolean {
    return this.captions
      .openTrack()
      .map((open) => open.isMadeFrom(track))
      .unwrapOr(false);
  }
}
