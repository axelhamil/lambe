import { Option } from "@lambe/kernel/option";
import type { DebugLog } from "@lambe/translation/application/ports/debug-log";
import type { VideoBrief } from "@lambe/translation/domain/contract/content-brief";
import { cleanText } from "@lambe/translation/domain/text/clean-text";
import type {
  CaptionSurface,
  CaptionSurfaceListener,
} from "../../../application/ports/caption-surface";
import type { WatchedVideoSource } from "../../../application/ports/watched-video-source";
import type { WatchedVideo } from "../../../domain/playback/watched-video";
import { VideoId } from "../../../domain/sentence/value-objects/video-id.vo";
import { type PlayerPage, playerOf, playerPageAt } from "../player/player-page";
import { parseTimedtext, type TimedtextCapture } from "../timedtext/json3-track";
import { listenTimedtext, replayTimedtext } from "../timedtext/timedtext-channel";
import {
  type CaptionsSwitch,
  playerCaptionsSwitch,
  subtitlesButtonSwitch,
} from "./captions-switch";
import { YOUTUBE_SELECTORS } from "./youtube-selectors";

interface YoutubePlayerSurfaceDeps {
  doc: Document;
  window: Window;
  videos: WatchedVideoSource;
  log: DebugLog;
}

const WATCH_PATH = "/watch";

const PRESSED = "aria-pressed";

const CLASS = "class";

const RATE_LIMITED = 429;

const HIDE_NATIVE_CSS = `.${YOUTUBE_SELECTORS.nativeHiddenClass} ${YOUTUBE_SELECTORS.captionContainer} { display: none !important; }`;

function videoIdOf(value: string | null | undefined): Option<VideoId> {
  const id = VideoId.create(value ?? "");

  return id.isSuccess ? Option.some(id.getValue()) : Option.none();
}

export class YoutubePlayerSurface implements CaptionSurface {
  private turnedCaptionsOn = false;

  private restoring = false;

  private adSeen = false;

  private captionsSeenOn = false;

  private embedded: string | undefined;

  private opened: string | undefined;

  private readonly subtitlesButton: CaptionsSwitch;

  private readonly playerCaptions: CaptionsSwitch;

  constructor(private readonly deps: YoutubePlayerSurfaceDeps) {
    this.subtitlesButton = subtitlesButtonSwitch(deps.doc);
    this.playerCaptions = playerCaptionsSwitch(deps.doc, deps.videos);
  }

  videoId(): Option<VideoId> {
    const { pathname, searchParams } = new URL(this.deps.window.location.href);
    const page = playerPageAt(pathname);

    if (page === "embed") return this.deps.videos.current().map(({ id }) => id);

    if (page === "shorts") return videoIdOf(pathname.split("/")[2]);

    return pathname === WATCH_PATH ? videoIdOf(searchParams.get("v")) : Option.none();
  }

  isLive(): boolean {
    return this.openVideo()
      .map(({ live }) => live)
      .unwrapOr(false);
  }

  playheadMs(): Option<number> {
    return this.video().map((video) => Math.round(video.currentTime * 1000));
  }

  seekTo(ms: number): void {
    const video = this.video().toUndefined();

    if (video !== undefined) video.currentTime = ms / 1000;
  }

  readBrief(): VideoBrief {
    const { window } = this.deps;
    const place: Pick<VideoBrief, "kind" | "host" | "url"> = {
      kind: "captions",
      host: window.location.host,
      url: window.location.href,
    };

    if (this.page() !== "watch") return { ...place, ...this.playerBrief() };

    const metadata = this.currentMetadata();
    const read = (selector: string): string =>
      cleanText(metadata?.querySelector(selector)?.textContent);

    return {
      ...place,
      title: read(YOUTUBE_SELECTORS.title),
      channel: read(YOUTUBE_SELECTORS.channel),
      description: read(YOUTUBE_SELECTORS.description),
    };
  }

  watch(listener: CaptionSurfaceListener): () => void {
    const { doc, window } = this.deps;
    const onMediaEvent = (event: Event): void => {
      if (!this.isMainVideo(event.target)) return;

      this.followEmbedded(listener);
      this.observeCaptions(listener);
      listener.onPlayhead(this.playheadMs(), event.type === "seeked");
    };
    const onNavigate = (): void => this.openAnother(listener);
    const onLeave = (): void => this.restoreCaptions();
    const stopTimedtext = listenTimedtext(doc, (capture) => this.relayTrack(capture, listener));
    const observer = new MutationObserver((records) => {
      this.observePressed(records, listener);
      this.observeAd(listener);
    });

    this.adSeen = this.adShowing();
    this.opened = this.openId();

    doc.addEventListener("timeupdate", onMediaEvent, true);
    doc.addEventListener("seeked", onMediaEvent, true);
    doc.addEventListener(YOUTUBE_SELECTORS.navigateFinishEvent, onNavigate);
    window.addEventListener("pagehide", onLeave);
    observer.observe(doc.documentElement, {
      subtree: true,
      attributes: true,
      attributeFilter: [PRESSED, CLASS],
      attributeOldValue: true,
    });

    return () => {
      stopTimedtext();
      observer.disconnect();
      doc.removeEventListener("timeupdate", onMediaEvent, true);
      doc.removeEventListener("seeked", onMediaEvent, true);
      doc.removeEventListener(YOUTUBE_SELECTORS.navigateFinishEvent, onNavigate);
      window.removeEventListener("pagehide", onLeave);
    };
  }

  loadCaptions(): boolean {
    const captions = this.captionsSwitch();
    const state = captions.state();

    this.restoring = false;

    if (state !== "off") return state === "on";

    this.turnedCaptionsOn = true;
    captions.press();

    return true;
  }

  reloadCaptions(): boolean {
    const captions = this.captionsSwitch();

    if (captions.state() !== "on") return this.loadCaptions();

    captions.press();
    captions.press();

    return true;
  }

  adShowing(): boolean {
    return this.player()?.classList.contains(YOUTUBE_SELECTORS.adShowingClass) ?? false;
  }

  restoreCaptions(): void {
    if (!this.turnedCaptionsOn) return;

    this.turnedCaptionsOn = false;
    this.captionsSeenOn = false;
    const captions = this.captionsSwitch();

    if (captions.state() !== "on") return;

    this.restoring = this.page() === "watch";
    captions.press();
  }

  hideNative(hidden: boolean): void {
    const { doc } = this.deps;

    this.installStyle();

    for (const player of doc.querySelectorAll(`.${YOUTUBE_SELECTORS.nativeHiddenClass}`))
      player.classList.remove(YOUTUBE_SELECTORS.nativeHiddenClass);

    if (hidden) this.player()?.classList.add(YOUTUBE_SELECTORS.nativeHiddenClass);
  }

  private page(): PlayerPage {
    return playerPageAt(this.deps.window.location.pathname);
  }

  private captionsSwitch(): CaptionsSwitch {
    return this.page() === "watch" ? this.subtitlesButton : this.playerCaptions;
  }

  private openId(): string | undefined {
    return this.videoId()
      .map(({ value }) => value)
      .toUndefined();
  }

  private isBetweenVideos(): boolean {
    const open = this.openId();

    return open === undefined || open !== this.opened;
  }

  private openVideo(): Option<WatchedVideo> {
    const open = this.openId();

    return this.deps.videos.current().filter(({ id }) => id.value === open);
  }

  private playerBrief(): Pick<VideoBrief, "title" | "channel" | "description"> {
    return this.openVideo()
      .map(({ title, author, description }) => ({
        title: cleanText(title),
        channel: cleanText(author),
        description: cleanText(description),
      }))
      .unwrapOr({ title: "", channel: "", description: "" });
  }

  private openAnother(listener: CaptionSurfaceListener): void {
    this.captionsSeenOn = false;
    this.opened = this.openId();
    listener.onNavigate(this.videoId());
    replayTimedtext(this.deps.doc);
  }

  private followEmbedded(listener: CaptionSurfaceListener): void {
    if (this.page() !== "embed") return;

    const open = this.openId();

    if (open === undefined || open === this.embedded) return;

    this.embedded = open;
    this.openAnother(listener);
  }

  private observeCaptions(listener: CaptionSurfaceListener): void {
    if (this.page() === "watch" || this.adShowing()) return;

    const state = this.playerCaptions.state();

    if (state === "off" && this.captionsSeenOn) {
      this.turnedCaptionsOn = false;
      listener.onCaptionsOff();
    }

    this.captionsSeenOn = state === "on";
  }

  private relayTrack(capture: TimedtextCapture, listener: CaptionSurfaceListener): void {
    if (!this.isForCurrentVideo(capture)) return;

    if (capture.status === RATE_LIMITED) {
      listener.onTrackFailure("rate-limited");
      return;
    }

    if (capture.body === "") {
      listener.onTrackFailure("empty");
      return;
    }

    const parsed = parseTimedtext(capture);

    if (parsed.isFailure) {
      this.deps.log.debug("Lambë: timedtext capture dropped", parsed.getError());
      return;
    }

    listener.onTrack(parsed.getValue());
  }

  private isForCurrentVideo(capture: TimedtextCapture): boolean {
    const requested = URL.parse(capture.url)?.searchParams.get("v");
    const current = this.videoId()
      .map((id) => id.value)
      .toUndefined();

    return current !== undefined && requested === current;
  }

  private observeAd(listener: CaptionSurfaceListener): void {
    const showing = this.adShowing();

    if (showing === this.adSeen) return;

    this.adSeen = showing;
    listener.onAd(showing);
  }

  private observePressed(records: MutationRecord[], listener: CaptionSurfaceListener): void {
    const turnedOff = records.some(
      (record) =>
        record.attributeName === PRESSED &&
        record.target instanceof Element &&
        record.target.matches(YOUTUBE_SELECTORS.subtitlesButton) &&
        this.player()?.contains(record.target) === true &&
        record.oldValue === "true" &&
        record.target.getAttribute(PRESSED) === "false",
    );

    if (!turnedOff) return;

    if (this.restoring) {
      this.restoring = false;
      return;
    }

    if (this.isBetweenVideos()) return;

    this.turnedCaptionsOn = false;
    listener.onCaptionsOff();
  }

  private isMainVideo(target: EventTarget | null): boolean {
    return (
      target instanceof Element &&
      target.matches(YOUTUBE_SELECTORS.video) &&
      this.player()?.contains(target) === true
    );
  }

  private currentMetadata(): Element | null {
    const metadata = this.deps.doc.querySelector(YOUTUBE_SELECTORS.metadata);
    const shown = metadata?.getAttribute(YOUTUBE_SELECTORS.metadataVideoAttribute);
    const current = this.videoId()
      .map((id) => id.value)
      .toUndefined();

    return shown !== undefined && shown === current ? metadata : null;
  }

  private player(): Element | null {
    return playerOf(this.deps.doc, this.page());
  }

  private video(): Option<HTMLMediaElement> {
    const video = this.player()?.querySelector(YOUTUBE_SELECTORS.video);

    if (!(video instanceof HTMLMediaElement) || this.adShowing()) return Option.none();

    return Option.some(video);
  }

  private installStyle(): void {
    const { doc } = this.deps;

    if (doc.getElementById(YOUTUBE_SELECTORS.styleId) !== null) return;

    const style = doc.createElement("style");
    style.id = YOUTUBE_SELECTORS.styleId;
    style.textContent = HIDE_NATIVE_CSS;
    doc.head.append(style);
  }
}
