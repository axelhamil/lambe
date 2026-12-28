import { Aggregate } from "@lambe/kernel/aggregate";
import { Option } from "@lambe/kernel/option";
import { type CaptionFailure, isUntranslatable } from "../playback/caption-error";
import type { CaptionTrack } from "../sentence/caption-track";
import type { VideoId } from "../sentence/value-objects/video-id.vo";
import { RecentTracks } from "../track/recent-tracks";
import type { TranslatedTrack } from "../track/translated-track";
import { CaptionsFailedEvent } from "./events/captions-failed.event";
import { CaptionsTranslatedEvent } from "./events/captions-translated.event";
import { CaptionsTurnedOffEvent } from "./events/captions-turned-off.event";
import { CaptionsTurnedOnEvent, type StartedBy } from "./events/captions-turned-on.event";

export type CaptionState =
  | { kind: "original" }
  | { kind: "translating" }
  | { kind: "translated"; untranslated?: number }
  | { kind: "error"; error: CaptionFailure };

export class VideoCaptions extends Aggregate {
  private readonly knownTracks = new RecentTracks<CaptionTrack>();
  private current: CaptionState = { kind: "original" };
  private startedBy: StartedBy = "user";
  private track: Option<TranslatedTrack> = Option.none();

  public state(): CaptionState {
    return this.current;
  }

  public openTrack(): Option<TranslatedTrack> {
    return this.track;
  }

  public isOn(): boolean {
    return this.current.kind !== "original";
  }

  public isShowingTranslation(): boolean {
    return this.current.kind === "translating" || this.current.kind === "translated";
  }

  public canTranslate(): boolean {
    return this.track.isSome() && this.isShowingTranslation();
  }

  public isAwaitingTrack(): boolean {
    return this.track.isNone() && this.current.kind === "translating";
  }

  public staysSilentAbout(error: CaptionFailure): boolean {
    return this.startedBy === "rule" && isUntranslatable(error);
  }

  public turnOn(startedBy: StartedBy): void {
    if (this.isOn()) return;

    this.startedBy = startedBy;
    this.current = { kind: "translating" };
    this.addEvent(new CaptionsTurnedOnEvent({ startedBy }));
  }

  public takeOver(): void {
    this.startedBy = "user";
  }

  public turnOff({ byUser }: { byUser: boolean }): void {
    if (!this.isOn()) return;

    this.closeTrack();
    this.current = { kind: "original" };
    this.addEvent(new CaptionsTurnedOffEvent({ byUser }));
  }

  public remember(track: CaptionTrack): void {
    this.knownTracks.remember(track.videoId.value, track);
  }

  public knownTrack(videoId: Option<VideoId>): Option<CaptionTrack> {
    return videoId.flatMap(({ value }) => this.knownTracks.get(value));
  }

  public open(track: TranslatedTrack): void {
    this.track = Option.some(track);
  }

  public closeTrack(): void {
    this.track = Option.none();
  }

  public expectTranslation(): void {
    if (this.isOn()) this.current = { kind: "translating" };
  }

  public showTranslated(untranslated = 0): void {
    if (!this.isOn()) return;

    if (this.current.kind !== "translated") this.addEvent(new CaptionsTranslatedEvent());

    this.current = untranslated > 0 ? { kind: "translated", untranslated } : { kind: "translated" };
  }

  public complete(): void {
    if (this.track.isNone() || !this.isShowingTranslation()) return;

    const untranslated = this.track.unwrap().untranslatedCount();
    const { current } = this;

    if (current.kind === "translated" && (current.untranslated ?? 0) === untranslated) return;

    this.showTranslated(untranslated);
  }

  public fail(error: CaptionFailure): void {
    if (!this.isOn()) return;

    this.current = { kind: "error", error };
    this.addEvent(new CaptionsFailedEvent());
  }
}
