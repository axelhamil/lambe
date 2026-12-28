import { Option } from "@lambe/kernel/option";
import type { VideoBrief } from "@lambe/translation/domain/contract/content-brief";
import type { VideoId } from "../../domain/sentence/value-objects/video-id.vo";
import type { CaptionSurface, CaptionSurfaceListener } from "../ports/caption-surface";

export class InMemoryCaptionSurface implements CaptionSurface {
  public readonly listeners = new Set<CaptionSurfaceListener>();
  public readonly seeks: number[] = [];
  public loads = 0;
  public restores = 0;
  public reloads = 0;
  public adPlaying = false;
  public nativeHidden = false;
  public captionsAvailable = true;
  public live = false;

  public constructor(
    public video: Option<VideoId>,
    public playhead: Option<number>,
    public brief: VideoBrief,
  ) {}

  public videoId(): Option<VideoId> {
    return this.video;
  }

  public isLive(): boolean {
    return this.live;
  }

  public playheadMs(): Option<number> {
    return this.playhead;
  }

  public seekTo(ms: number): void {
    this.seeks.push(ms);
    this.playhead = Option.some(ms);
  }

  public readBrief(): VideoBrief {
    return this.brief;
  }

  public watch(listener: CaptionSurfaceListener): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  public loadCaptions(): boolean {
    this.loads += 1;

    return this.captionsAvailable;
  }

  public reloadCaptions(): boolean {
    this.reloads += 1;

    return this.captionsAvailable;
  }

  public adShowing(): boolean {
    return this.adPlaying;
  }

  public restoreCaptions(): void {
    this.restores += 1;
  }

  public hideNative(hidden: boolean): void {
    this.nativeHidden = hidden;
  }
}
