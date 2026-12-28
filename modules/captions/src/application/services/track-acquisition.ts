import type { Option } from "@lambe/kernel/option";
import { isShowingTranslation } from "@lambe/translation/application/view-state";
import { type CaptionError, liveVideo, noCaptions } from "../../domain/playback/caption-error";
import type { VideoId } from "../../domain/sentence/value-objects/video-id.vo";
import type { CaptionLoadError } from "../caption-load-error";
import type { CaptionSurface } from "../ports/caption-surface";
import type { CaptionSession } from "../sessions/caption-session";

const UNTRANSLATABLE = new Set<string>(["NO_CAPTIONS", "LIVE_VIDEO"]);

export class TrackAcquisition {
  public constructor(
    private readonly session: CaptionSession,
    private readonly surface: CaptionSurface,
  ) {}

  public begin(videoId: Option<VideoId>, load: () => boolean): void {
    if (this.surface.isLive()) {
      this.giveUp();

      return;
    }

    const isAvailable = load();

    this.session.expectTranslation();

    const known = this.session.knownTrack(videoId);

    if (known.isSome()) this.session.startTrack(known.unwrap());
    else this.awaitTrack(isAvailable);
  }

  public retry(): boolean {
    const { session, surface } = this;

    if (!session.isActive() || session.state().kind !== "error") return false;

    session.takeOver();

    const track = session.translation.current().toUndefined();

    if (track !== undefined) {
      session.startTrack(track.source, track.isWhole());

      return true;
    }

    this.begin(surface.videoId(), () => surface.reloadCaptions());

    return isShowingTranslation(session.state());
  }

  public askAgain(): void {
    this.session.wait.cancel();

    if (!this.surface.reloadCaptions()) {
      this.giveUp();

      return;
    }

    this.expectTrack();
  }

  public giveUp(failure: CaptionError | CaptionLoadError = noCaptions()): void {
    const { session } = this;

    if (!session.isActive() || session.translation.current().isSome()) return;

    const error = this.surface.isLive() ? liveVideo() : failure;

    if (session.isStartedByRule() && UNTRANSLATABLE.has(error.code)) {
      session.turnOff({ restoreCaptions: true });

      return;
    }

    session.fail(error);
  }

  private awaitTrack(isAvailable: boolean): void {
    this.session.wait.startOver();

    if (this.surface.adShowing()) return;

    if (!isAvailable) {
      this.giveUp();

      return;
    }

    this.expectTrack();
  }

  private expectTrack(): void {
    this.session.wait.expect(() => this.onSilence());
  }

  private onSilence(): void {
    if (this.session.wait.wasSilentBefore()) this.giveUp();
    else this.askAgain();
  }
}
