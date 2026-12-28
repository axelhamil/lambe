import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { TrackAcquisition } from "../services/track-acquisition";
import type { TrackTranslation } from "../sessions/track-translation";

export class TranslateWholeVideoUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly acquisition: TrackAcquisition,
    private readonly translation: TrackTranslation,
    private readonly events: EventPublisher,
  ) {}

  public execute(): void {
    this.acquisition.retry();
    this.translation.askWhole();
    this.events.publish(this.captions.pullDomainEvents());
  }
}
