import { Option } from "@lambe/kernel/option";
import {
  type AutostartRule,
  canEverStart,
  ruleSignature,
} from "../../domain/playback/autostart-rule";
import type { VideoId } from "../../domain/sentence/value-objects/video-id.vo";
import type { CaptionViewState } from "../caption-view-state";

function idOf(video: Option<VideoId>): string | undefined {
  return video.map((id) => id.value).toUndefined();
}

function signatureOf(rule: Option<AutostartRule>): string {
  return rule.map(ruleSignature).unwrapOr("");
}

export class AutostartSession {
  private readonly held = new Set<string>();
  private rule: Option<AutostartRule> = Option.none();
  private video: string | undefined;
  private undecided = false;
  private startedVideo = false;

  public constructor(openVideo: Option<VideoId>) {
    this.video = idOf(openVideo);
  }

  public isOn(videoId: Option<VideoId>): boolean {
    return this.video !== undefined && idOf(videoId) === this.video;
  }

  public follow(rule: Option<AutostartRule>): void {
    if (signatureOf(rule) === signatureOf(this.rule)) return;

    this.rule = rule;
    this.undecided = true;
  }

  public ruleToDecide(): Option<AutostartRule> {
    return this.undecided ? this.rule.filter(canEverStart) : Option.none();
  }

  public decide(started: boolean): void {
    this.undecided = false;

    if (started) this.startedVideo = true;
  }

  public decideAgain(): void {
    this.release();
    this.undecided = true;
  }

  public endsWithVideo(): boolean {
    return this.startedVideo || this.rule.map(({ always }) => always).unwrapOr(false);
  }

  public moveTo(videoId: Option<VideoId>): void {
    this.video = idOf(videoId);
    this.startedVideo = false;
    this.undecided = true;
  }

  public followUser({ turnsOn }: { turnsOn: boolean }): void {
    if (turnsOn) this.release();
    else this.hold();

    this.startedVideo = false;
  }

  public followState({ kind }: CaptionViewState): void {
    if (kind === "error") this.hold();
    if (kind === "translated") this.release();
  }

  public isHeld(): boolean {
    return this.video !== undefined && this.held.has(this.video);
  }

  public hold(): void {
    if (this.video !== undefined) this.held.add(this.video);
  }

  private release(): void {
    if (this.video !== undefined) this.held.delete(this.video);
  }
}
