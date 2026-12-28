import type { Option } from "@lambe/kernel/option";
import type { VideoId } from "../../domain/sentence/value-objects/video-id.vo";
import type { CaptionSurface } from "../ports/caption-surface";
import type { TrackAcquisition } from "../services/track-acquisition";
import type { AutostartSession } from "../sessions/autostart-session";
import type { CaptionSession } from "../sessions/caption-session";

export class FollowNextVideoUseCase {
  public constructor(
    private readonly session: CaptionSession,
    private readonly autostart: AutostartSession,
    private readonly acquisition: TrackAcquisition,
    private readonly surface: CaptionSurface,
  ) {}

  public execute(videoId: Option<VideoId>): void {
    if (this.autostart.isOn(videoId)) return;

    if (this.autostart.endsWithVideo()) this.session.turnOff({ restoreCaptions: true });

    this.autostart.moveTo(videoId);
    this.session.endTrack();

    if (!this.session.isActive()) return;

    if (videoId.isNone()) this.waitForVideo();
    else this.acquisition.begin(videoId, () => this.surface.loadCaptions());
  }

  private waitForVideo(): void {
    this.surface.hideNative(false);
  }
}
