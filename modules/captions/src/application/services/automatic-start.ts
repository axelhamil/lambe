import { Option } from "@lambe/kernel/option";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { Autostart } from "../../domain/playback/autostart.aggregate";
import { mayStart } from "../../domain/playback/autostart-rule";
import type { WatchedVideo } from "../../domain/playback/watched-video";
import type { CaptionSurface } from "../ports/caption-surface";
import type { WatchedVideoSource } from "../ports/watched-video-source";
import type { TrackAcquisition } from "./track-acquisition";

export interface AutomaticStartDeps {
  surface: CaptionSurface;
  videos: WatchedVideoSource;
  warmUp(): void;
}

export class AutomaticStart {
  public constructor(
    private readonly autostart: Autostart,
    private readonly captions: VideoCaptions,
    private readonly acquisition: TrackAcquisition,
    private readonly deps: AutomaticStartDeps,
  ) {}

  public attempt(): void {
    const rule = this.autostart.ruleToDecide().toUndefined();

    if (rule === undefined || this.deps.surface.adShowing()) return;

    const video = this.openVideo().toUndefined();

    if (video === undefined) return;

    if (this.captions.isOn() || this.autostart.isHeld() || !mayStart(rule, video)) {
      this.autostart.decide();

      return;
    }

    if (!this.start()) return;

    this.autostart.decide();
    this.deps.warmUp();
  }

  private openVideo(): Option<WatchedVideo> {
    const { surface, videos } = this.deps;
    const open = surface.videoId().filter((id) => this.autostart.isOn(Option.some(id)));

    return open.flatMap((id) => videos.current().filter((video) => video.id.value === id.value));
  }

  private start(): boolean {
    const { surface } = this.deps;

    if (surface.isLive() || !surface.loadCaptions()) return false;

    this.captions.turnOn("rule");
    this.acquisition.begin(surface.videoId(), () => true);

    return true;
  }
}
