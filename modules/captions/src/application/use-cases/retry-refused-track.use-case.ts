import { type CaptionLoadFailure, captionLoadError } from "../caption-load-error";
import type { CaptionSurface } from "../ports/caption-surface";
import type { TrackAcquisition } from "../services/track-acquisition";
import type { CaptionSession } from "../sessions/caption-session";

export class RetryRefusedTrackUseCase {
  public constructor(
    private readonly session: CaptionSession,
    private readonly acquisition: TrackAcquisition,
    private readonly surface: CaptionSurface,
  ) {}

  public execute(failure: CaptionLoadFailure): void {
    const { wait } = this.session;

    if (!this.session.isAwaitingTrack() || wait.isRetrying() || this.surface.adShowing()) return;

    if (wait.isOutOfRetries()) this.acquisition.giveUp(captionLoadError(failure));
    else wait.retryLater(() => this.acquisition.askAgain());
  }
}
