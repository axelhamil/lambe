import type { Option } from "@lambe/kernel/option";
import { ViewStateSource } from "@lambe/translation/application/view-state";
import type { Transcript } from "../../domain/export/transcript";
import type { CaptionTrack } from "../../domain/sentence/caption-track";
import type { VideoId } from "../../domain/sentence/value-objects/video-id.vo";
import { RecentTracks } from "../../domain/track/recent-tracks";
import type { CaptionFailure } from "../caption-view-state";
import type { CaptionView } from "../ports/caption-view";
import { TrackTranslation, type TrackTranslationDeps } from "./track-translation";
import { type TrackDelays, TrackWait } from "./track-wait";

export type CaptionSessionDeps = TrackTranslationDeps & TrackDelays;

export type StartedBy = "user" | "rule";

export class CaptionSession extends ViewStateSource<CaptionFailure> implements CaptionView {
  public readonly translation: TrackTranslation;
  public readonly wait: TrackWait;
  private readonly tracks = new RecentTracks<CaptionTrack>();
  private active = false;
  private startedBy: StartedBy = "user";

  public constructor(private readonly deps: CaptionSessionDeps) {
    super();
    this.translation = new TrackTranslation(this.views, deps);
    this.wait = new TrackWait(deps);
  }

  public transcript(): Option<Transcript> {
    return this.translation.transcript();
  }

  public watchTranscript(watcher: () => void): () => void {
    return this.translation.watchTranscript(watcher);
  }

  public whenIdle(): Promise<void> {
    return this.translation.whenIdle();
  }

  public isActive(): boolean {
    return this.active;
  }

  public isStartedByRule(): boolean {
    return this.startedBy === "rule";
  }

  public isAwaitingTrack(): boolean {
    return this.translation.current().isNone() && this.views.current().kind === "translating";
  }

  public turnOn(startedBy: StartedBy): void {
    this.active = true;
    this.startedBy = startedBy;
  }

  public takeOver(): void {
    this.startedBy = "user";
  }

  public turnOff({ restoreCaptions }: { restoreCaptions: boolean }): void {
    if (!this.active) return;

    this.active = false;
    this.endTrack();
    this.deps.surface.hideNative(false);

    if (restoreCaptions) this.deps.surface.restoreCaptions();

    this.views.set({ kind: "original" });
  }

  public expectTranslation(): void {
    this.deps.surface.hideNative(true);
    this.views.set({ kind: "translating" });
  }

  public fail(error: CaptionFailure): void {
    this.wait.cancel();
    this.deps.surface.hideNative(false);
    this.views.set({ kind: "error", error });
  }

  public remember(track: CaptionTrack): void {
    this.tracks.remember(track.videoId.value, track);
  }

  public knownTrack(videoId: Option<VideoId>): Option<CaptionTrack> {
    return videoId.flatMap(({ value }) => this.tracks.get(value));
  }

  public startTrack(track: CaptionTrack, whole = false): void {
    this.wait.cancel();
    this.translation.start(track, whole);
  }

  public endTrack(): void {
    this.wait.cancel();
    this.translation.end();
  }
}
