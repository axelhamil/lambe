import type { Transcript } from "../../domain/export/transcript";
import type { TranslatedTrack } from "../../domain/track/translated-track";
import type { CaptionDisplay } from "../ports/caption-display";
import type { CaptionSurface } from "../ports/caption-surface";
import type { CaptionShortener } from "../services/caption-shortener";

export interface CaptionFeedDeps {
  surface: CaptionSurface;
  display: CaptionDisplay;
}

export class CaptionFeed {
  private readonly watchers = new Set<() => void>();

  public constructor(
    private readonly shortener: CaptionShortener,
    private readonly deps: CaptionFeedDeps,
  ) {}

  public watch(watcher: () => void): () => void {
    this.watchers.add(watcher);

    return () => {
      this.watchers.delete(watcher);
    };
  }

  public tell(): void {
    for (const watcher of this.watchers) watcher();
  }

  public show(track: TranslatedTrack): void {
    this.deps.display.update(track.shownLines());
    this.tell();
  }

  public clear(): void {
    this.deps.display.clear();
    this.tell();
  }

  public settle(track: TranslatedTrack): void {
    const isDone = !track.hasPending() && !this.isStillChanging(track);

    if (isDone && this.deps.surface.playheadMs().isSome()) track.finish();

    this.tell();
  }

  public transcriptOf(track: TranslatedTrack): Transcript {
    const { source, target } = track;

    return {
      videoId: source.videoId,
      source: source.language,
      target,
      lines: track.transcriptLines(),
      finishing: track.hasPending() ? track.isWhole() : this.isStillChanging(track),
    };
  }

  private isStillChanging(track: TranslatedTrack): boolean {
    return track.hasPreviews() || this.shortener.hasWork();
  }
}
