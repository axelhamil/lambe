import type { CaptionSurface } from "../ports/caption-surface";
import type { AutostartSession } from "../sessions/autostart-session";
import type { CaptionSession } from "../sessions/caption-session";

export class FollowCaptionsOffUseCase {
  public constructor(
    private readonly session: CaptionSession,
    private readonly autostart: AutostartSession,
    private readonly surface: CaptionSurface,
  ) {}

  public execute(): void {
    if (this.session.isActive() && this.autostart.isOn(this.surface.videoId()))
      this.autostart.hold();

    this.session.turnOff({ restoreCaptions: false });
  }
}
