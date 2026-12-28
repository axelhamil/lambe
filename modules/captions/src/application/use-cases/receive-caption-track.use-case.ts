import type { CaptionTrack } from "../../domain/sentence/caption-track";
import type { CaptionSurface } from "../ports/caption-surface";
import type { CaptionSession } from "../sessions/caption-session";

export class ReceiveCaptionTrackUseCase {
  public constructor(
    private readonly session: CaptionSession,
    private readonly surface: CaptionSurface,
  ) {}

  public execute(track: CaptionTrack): void {
    this.session.remember(track);

    if (!this.session.isActive() || this.isOpen(track) || this.surface.isLive()) return;

    this.session.startTrack(track);
  }

  private isOpen(track: CaptionTrack): boolean {
    return this.session.translation
      .current()
      .map((open) => open.isMadeFrom(track))
      .unwrapOr(false);
  }
}
