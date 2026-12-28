import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import { type CaptionLoadFailure, captionLoadError } from "../../domain/playback/caption-error";
import type { CaptionSurface } from "../ports/caption-surface";
import type { TrackAcquisition } from "../services/track-acquisition";
import type { TrackWait } from "../sessions/track-wait";

export class RetryRefusedTrackUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly acquisition: TrackAcquisition,
    private readonly wait: TrackWait,
    private readonly surface: CaptionSurface,
    private readonly events: EventPublisher,
  ) {}

  public execute(failure: CaptionLoadFailure): void {
    const { captions, wait } = this;

    if (!captions.isAwaitingTrack() || wait.isRetrying() || this.surface.adShowing()) return;

    if (wait.isOutOfRetries()) this.acquisition.giveUp(captionLoadError(failure));
    else wait.retryLater();

    this.events.publish(captions.pullDomainEvents());
  }
}
