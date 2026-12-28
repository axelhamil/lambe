import type { TrackAcquisition } from "../services/track-acquisition";
import type { CaptionSession } from "../sessions/caption-session";

export class FollowAdUseCase {
  public constructor(
    private readonly session: CaptionSession,
    private readonly acquisition: TrackAcquisition,
  ) {}

  public execute({ showing }: { showing: boolean }): void {
    if (!this.session.isAwaitingTrack()) return;

    if (showing) this.session.wait.cancel();
    else this.acquisition.askAgain();
  }
}
