import { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { ChannelId } from "../../domain/playback/value-objects/channel-id.vo";
import { needsTranslation, type WatchedVideo } from "../../domain/playback/watched-video";
import type { VideoId } from "../../domain/sentence/value-objects/video-id.vo";
import type { CaptionSurface } from "../ports/caption-surface";
import type { WatchedVideoSource } from "../ports/watched-video-source";
import type { CaptionTranslationService } from "./caption-translation.service";

export interface AutostartRule {
  always: boolean;
  channels: ChannelId[];
  target: LanguageCode;
}

export interface CaptionAutostartDeps {
  surface: CaptionSurface;
  captions: CaptionTranslationService;
  videos: WatchedVideoSource;
  warmUp(): void;
}

function idOf(video: Option<VideoId>): string | undefined {
  return video.map((id) => id.value).toUndefined();
}

function signatureOf(rule: Option<AutostartRule>): string {
  return rule
    .map(({ always, channels, target }) =>
      [always, target.value, ...channels.map((channel) => channel.value)].join(" "),
    )
    .unwrapOr("");
}

function covers(rule: AutostartRule, video: WatchedVideo): boolean {
  if (rule.always) return true;

  return video.channel
    .map(({ id }) => rule.channels.some((channel) => channel.value === id.value))
    .unwrapOr(false);
}

export class CaptionAutostartService {
  private readonly held = new Set<string>();
  private rule: Option<AutostartRule> = Option.none();
  private video: string | undefined;
  private undecided = false;
  private automatic = false;

  public constructor(private readonly deps: CaptionAutostartDeps) {
    this.video = idOf(deps.surface.videoId());
  }

  public attach(): () => void {
    const { surface, captions } = this.deps;
    const listener = captions.listener();
    const unsubscribe = captions.subscribe((state) => {
      if (state.kind === "error") this.hold();
      if (state.kind === "translated") this.release();
    });
    const unwatch = surface.watch({
      ...listener,
      onPlayhead: (ms, seeked) => {
        listener.onPlayhead(ms, seeked);

        if (ms.isSome()) this.decide();
      },
      onNavigate: (videoId) => {
        if (!this.leaveFor(videoId)) return;

        listener.onNavigate(videoId);
      },
      onCaptionsOff: () => {
        if (this.isRunning() && this.isStillOpen()) this.hold();

        listener.onCaptionsOff();
      },
    });

    return () => {
      unwatch();
      unsubscribe();
    };
  }

  public follow(rule: Option<AutostartRule>): void {
    if (signatureOf(rule) === signatureOf(this.rule)) return;

    this.rule = rule;
    this.undecided = true;
  }

  public startNow(): void {
    this.release();
    this.undecided = true;
    this.decide();
  }

  public async toggle(): Promise<void> {
    if (this.isRunning()) this.hold();
    else this.release();

    this.automatic = false;

    return this.deps.captions.toggle();
  }

  private leaveFor(videoId: Option<VideoId>): boolean {
    const next = idOf(videoId);

    if (next !== undefined && next === this.video) return false;

    const always = this.rule.map((rule) => rule.always).unwrapOr(false);

    if (this.automatic || always) this.deps.captions.stop();

    this.video = next;
    this.automatic = false;
    this.undecided = true;

    return true;
  }

  private decide(): void {
    const rule = this.rule.toUndefined();

    if (!this.undecided || rule === undefined || this.deps.surface.adShowing()) return;

    if (!rule.always && rule.channels.length === 0) return;

    const video = this.openVideo().toUndefined();

    if (video === undefined) return;

    if (!this.mayStart(rule, video)) {
      this.undecided = false;

      return;
    }

    if (!this.deps.captions.start()) return;

    this.undecided = false;
    this.automatic = true;
    this.deps.warmUp();
  }

  private mayStart(rule: AutostartRule, video: WatchedVideo): boolean {
    if (this.isRunning() || this.held.has(video.id.value)) return false;

    return covers(rule, video) && needsTranslation(video, rule.target);
  }

  private openVideo(): Option<WatchedVideo> {
    if (!this.isStillOpen()) return Option.none();

    return this.deps.videos.current().filter(({ id }) => id.value === this.video);
  }

  private isStillOpen(): boolean {
    return this.video !== undefined && idOf(this.deps.surface.videoId()) === this.video;
  }

  private isRunning(): boolean {
    return this.deps.captions.state().kind !== "original";
  }

  private hold(): void {
    if (this.video !== undefined) this.held.add(this.video);
  }

  private release(): void {
    if (this.video !== undefined) this.held.delete(this.video);
  }
}
