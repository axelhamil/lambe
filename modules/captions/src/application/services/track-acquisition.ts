import type { Option } from "@lambe/kernel/option";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import { type CaptionError, liveVideo, noCaptions } from "../../domain/playback/caption-error";
import type { VideoId } from "../../domain/sentence/value-objects/video-id.vo";
import type { CaptionSurface } from "../ports/caption-surface";
import type { CaptionFeed } from "../sessions/caption-feed";
import type { TrackTranslation } from "../sessions/track-translation";
import type { TrackWait } from "../sessions/track-wait";

export class TrackAcquisition {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly translation: TrackTranslation,
    private readonly wait: TrackWait,
    private readonly feed: CaptionFeed,
    private readonly surface: CaptionSurface,
  ) {}

  public begin(videoId: Option<VideoId>, load: () => boolean): void {
    if (this.surface.isLive()) {
      this.giveUp();

      return;
    }

    const isAvailable = load();

    this.surface.hideNative(true);
    this.captions.expectTranslation();
    this.feed.tellState();

    const known = this.captions.knownTrack(videoId);

    if (known.isSome()) this.translation.start(known.unwrap());
    else this.awaitTrack(isAvailable);
  }

  public retry(): boolean {
    const { captions, surface } = this;

    if (captions.state().kind !== "error") return false;

    captions.takeOver();

    const track = captions.openTrack().toUndefined();

    if (track !== undefined) {
      this.translation.start(track.source, track.isWhole());

      return true;
    }

    this.begin(surface.videoId(), () => surface.reloadCaptions());

    return captions.isShowingTranslation();
  }

  public askAgain(): void {
    this.wait.cancel();

    if (this.surface.reloadCaptions()) this.wait.expect();
    else this.giveUp();
  }

  public giveUp(failure: CaptionError = noCaptions()): void {
    const { captions } = this;

    if (!captions.isOn() || captions.openTrack().isSome()) return;

    const error = this.surface.isLive() ? liveVideo() : failure;

    if (captions.staysSilentAbout(error)) {
      this.translation.turnOff({ byUser: false, restoreCaptions: true });

      return;
    }

    this.wait.cancel();
    this.surface.hideNative(false);
    captions.fail(error);
    this.feed.tellState();
  }

  private awaitTrack(isAvailable: boolean): void {
    this.wait.startOver();

    if (this.surface.adShowing()) return;

    if (isAvailable) this.wait.expect();
    else this.giveUp();
  }
}
