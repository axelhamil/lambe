import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { TrackAcquisition } from "../services/track-acquisition";

export class RetryCaptionsUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly acquisition: TrackAcquisition,
    private readonly events: EventPublisher,
  ) {}

  public execute(): boolean {
    const isTrying = this.acquisition.retry();

    this.events.publish(this.captions.pullDomainEvents());

    return isTrying;
  }
}
