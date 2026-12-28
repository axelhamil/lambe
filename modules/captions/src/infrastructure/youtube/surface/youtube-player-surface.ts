import type { Option } from "@lambe/kernel/option";
import type { DebugLog } from "@lambe/translation/application/ports/debug-log";
import type { VideoBrief } from "@lambe/translation/domain/contract/content-brief";
import type {
  CaptionSurface,
  CaptionSurfaceListener,
} from "../../../application/ports/caption-surface";
import type { VideoId } from "../../../domain/sentence/value-objects/video-id.vo";
import { parseTimedtext, type TimedtextCapture } from "../timedtext/json3-track";
import { listenTimedtext, replayTimedtext } from "../timedtext/timedtext-channel";
import {
  type CaptionsSwitch,
  playerCaptionsSwitch,
  subtitlesButtonSwitch,
} from "./captions-switch";
import { OpenPage, type OpenPageDeps } from "./open-page";
import { YOUTUBE_SELECTORS } from "./youtube-selectors";

interface YoutubePlayerSurfaceDeps extends OpenPageDeps {
  log: DebugLog;
}

const PRESSED = "aria-pressed";

const CLASS = "class";

const RATE_LIMITED = 429;

const HIDE_NATIVE_CSS = `.${YOUTUBE_SELECTORS.nativeHiddenClass} ${YOUTUBE_SELECTORS.captionContainer} { display: none !important; }`;

export class YoutubePlayerSurface implements CaptionSurface {
  private turnedCaptionsOn = false;

  private restoring = false;

  private adSeen = false;

  private captionsSeenOn = false;

  private embedded: string | undefined;

  private opened: string | undefined;

  private readonly page: OpenPage;

  private readonly subtitlesButton: CaptionsSwitch;

  private readonly playerCaptions: CaptionsSwitch;

  constructor(private readonly deps: YoutubePlayerSurfaceDeps) {
    this.page = new OpenPage(deps);
    this.subtitlesButton = subtitlesButtonSwitch(deps.doc);
    this.playerCaptions = playerCaptionsSwitch(deps.doc, deps.videos);
  }

  videoId(): Option<VideoId> {
    return this.page.videoId();
  }

  isLive(): boolean {
    return this.page.isLive();
  }

  adShowing(): boolean {
    return this.page.adShowing();
  }

  playheadMs(): Option<number> {
    return this.page.playheadMs();
  }

  readBrief(): VideoBrief {
    return this.page.readBrief();
  }

  seekTo(ms: number): void {
    const video = this.page.video().toUndefined();

    if (video !== undefined) video.currentTime = ms / 1000;
  }

  watch(listener: CaptionSurfaceListener): () => void {
    const { doc, window } = this.deps;
    const onMediaEvent = (event: Event): void => {
      if (!this.page.isMainVideo(event.target)) return;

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
    this.opened = this.page.openId();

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

  restoreCaptions(): void {
    if (!this.turnedCaptionsOn) return;

    this.turnedCaptionsOn = false;
    this.captionsSeenOn = false;
    const captions = this.captionsSwitch();

    if (captions.state() !== "on") return;

    this.restoring = this.page.kind() === "watch";
    captions.press();
  }

  hideNative(hidden: boolean): void {
    const { doc } = this.deps;

    this.installStyle();

    for (const player of doc.querySelectorAll(`.${YOUTUBE_SELECTORS.nativeHiddenClass}`))
      player.classList.remove(YOUTUBE_SELECTORS.nativeHiddenClass);

    if (hidden) this.page.player()?.classList.add(YOUTUBE_SELECTORS.nativeHiddenClass);
  }

  private captionsSwitch(): CaptionsSwitch {
    return this.page.kind() === "watch" ? this.subtitlesButton : this.playerCaptions;
  }

  private isBetweenVideos(): boolean {
    const open = this.page.openId();

    return open === undefined || open !== this.opened;
  }

  private openAnother(listener: CaptionSurfaceListener): void {
    this.captionsSeenOn = false;
    this.opened = this.page.openId();
    listener.onNavigate(this.videoId());
    replayTimedtext(this.deps.doc);
  }

  private followEmbedded(listener: CaptionSurfaceListener): void {
    if (this.page.kind() !== "embed") return;

    const open = this.page.openId();

    if (open === undefined || open === this.embedded) return;

    this.embedded = open;
    this.openAnother(listener);
  }

  private observeCaptions(listener: CaptionSurfaceListener): void {
    if (this.page.kind() === "watch" || this.adShowing()) return;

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
        this.page.player()?.contains(record.target) === true &&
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

  private installStyle(): void {
    const { doc } = this.deps;

    if (doc.getElementById(YOUTUBE_SELECTORS.styleId) !== null) return;

    const style = doc.createElement("style");
    style.id = YOUTUBE_SELECTORS.styleId;
    style.textContent = HIDE_NATIVE_CSS;
    doc.head.append(style);
  }
}
