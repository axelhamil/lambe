import { Option } from "@lambe/kernel/option";
import type { VideoBrief } from "@lambe/translation/domain/contract/content-brief";
import { cleanText } from "@lambe/translation/domain/text/clean-text";
import type { WatchedVideoSource } from "../../../application/ports/watched-video-source";
import type { WatchedVideo } from "../../../domain/playback/watched-video";
import { VideoId } from "../../../domain/sentence/value-objects/video-id.vo";
import { type PlayerPage, playerOf, playerPageAt } from "../player/player-page";
import { YOUTUBE_SELECTORS } from "./youtube-selectors";

export interface OpenPageDeps {
  doc: Document;
  window: Window;
  videos: WatchedVideoSource;
}

const WATCH_PATH = "/watch";

function videoIdOf(value: string | null | undefined): Option<VideoId> {
  const id = VideoId.create(value ?? "");

  return id.isSuccess ? Option.some(id.getValue()) : Option.none();
}

export class OpenPage {
  constructor(private readonly deps: OpenPageDeps) {}

  kind(): PlayerPage {
    return playerPageAt(this.deps.window.location.pathname);
  }

  videoId(): Option<VideoId> {
    const { pathname, searchParams } = new URL(this.deps.window.location.href);
    const page = playerPageAt(pathname);

    if (page === "embed") return this.deps.videos.current().map(({ id }) => id);

    if (page === "shorts") return videoIdOf(pathname.split("/")[2]);

    return pathname === WATCH_PATH ? videoIdOf(searchParams.get("v")) : Option.none();
  }

  openId(): string | undefined {
    return this.videoId()
      .map(({ value }) => value)
      .toUndefined();
  }

  isLive(): boolean {
    return this.openVideo()
      .map(({ live }) => live)
      .unwrapOr(false);
  }

  player(): Element | null {
    return playerOf(this.deps.doc, this.kind());
  }

  video(): Option<HTMLMediaElement> {
    const video = this.player()?.querySelector(YOUTUBE_SELECTORS.video);

    if (!(video instanceof HTMLMediaElement) || this.adShowing()) return Option.none();

    return Option.some(video);
  }

  isMainVideo(target: EventTarget | null): boolean {
    return (
      target instanceof Element &&
      target.matches(YOUTUBE_SELECTORS.video) &&
      this.player()?.contains(target) === true
    );
  }

  adShowing(): boolean {
    return this.player()?.classList.contains(YOUTUBE_SELECTORS.adShowingClass) ?? false;
  }

  playheadMs(): Option<number> {
    return this.video().map((video) => Math.round(video.currentTime * 1000));
  }

  readBrief(): VideoBrief {
    const { window } = this.deps;
    const place: Pick<VideoBrief, "kind" | "host" | "url"> = {
      kind: "captions",
      host: window.location.host,
      url: window.location.href,
    };

    if (this.kind() !== "watch") return { ...place, ...this.playerBrief() };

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

  private currentMetadata(): Element | null {
    const metadata = this.deps.doc.querySelector(YOUTUBE_SELECTORS.metadata);
    const shown = metadata?.getAttribute(YOUTUBE_SELECTORS.metadataVideoAttribute);
    const current = this.videoId()
      .map((id) => id.value)
      .toUndefined();

    return shown !== undefined && shown === current ? metadata : null;
  }
}
