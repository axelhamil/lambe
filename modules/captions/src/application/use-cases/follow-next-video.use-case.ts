import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { Option } from "@lambe/kernel/option";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { Autostart } from "../../domain/playback/autostart.aggregate";
import type { VideoId } from "../../domain/sentence/value-objects/video-id.vo";
import type { CaptionSurface } from "../ports/caption-surface";
import type { TrackAcquisition } from "../services/track-acquisition";
import type { TrackTranslation } from "../sessions/track-translation";

export class FollowNextVideoUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly autostart: Autostart,
    private readonly acquisition: TrackAcquisition,
    private readonly translation: TrackTranslation,
    private readonly surface: CaptionSurface,
    private readonly events: EventPublisher,
  ) {}

  public execute(videoId: Option<VideoId>): void {
    if (this.autostart.isOn(videoId)) return;

    if (this.autostart.endsWithVideo())
      this.translation.turnOff({ byUser: false, restoreCaptions: true });

    this.autostart.moveTo(videoId);
    this.translation.end();

    if (this.captions.isOn()) this.goOnWith(videoId);

    this.events.publish(this.captions.pullDomainEvents());
  }

  private goOnWith(videoId: Option<VideoId>): void {
    if (videoId.isNone()) this.waitForVideo();
    else this.acquisition.begin(videoId, () => this.surface.loadCaptions());
  }

  private waitForVideo(): void {
    this.surface.hideNative(false);
  }
}
