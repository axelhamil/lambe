import type { CaptionSurface } from "../ports/caption-surface";
import type { TrackAcquisition } from "../services/track-acquisition";
import type { AutostartSession } from "../sessions/autostart-session";
import type { CaptionSession } from "../sessions/caption-session";

export class ToggleCaptionsUseCase {
  public constructor(
    private readonly session: CaptionSession,
    private readonly autostart: AutostartSession,
    private readonly acquisition: TrackAcquisition,
    private readonly surface: CaptionSurface,
  ) {}

  public execute(): void {
    const turnsOn = !this.session.isActive();

    this.autostart.followUser({ turnsOn });

    if (turnsOn) this.turnOn();
    else this.session.turnOff({ restoreCaptions: true });
  }

  private turnOn(): void {
    this.session.turnOn("user");
    this.acquisition.begin(this.surface.videoId(), () => this.surface.loadCaptions());
  }
}
