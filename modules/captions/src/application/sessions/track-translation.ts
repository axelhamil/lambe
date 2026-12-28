import type { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { Pause } from "@lambe/translation/application/dispatch/pause";
import {
  RequestPump,
  type RequestScope,
} from "@lambe/translation/application/dispatch/request-pump";
import { settle } from "@lambe/translation/application/dispatch/settle";
import type { BatchTranslator } from "@lambe/translation/application/ports/batch-translator";
import type { ProviderCapacity } from "@lambe/translation/application/ports/provider-capacity";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { Transcript } from "../../domain/export/transcript";
import { type CaptionSentence, segmentIdOf } from "../../domain/sentence/caption-sentence";
import type { CaptionTrack } from "../../domain/sentence/caption-track";
import { firstCaptionRequest } from "../../domain/track/caption-request";
import type { TranslatedTrack } from "../../domain/track/translated-track";
import type { TranslatedTracks } from "../../domain/track/translated-tracks";
import type { CaptionSurface } from "../ports/caption-surface";
import { CaptionShortener } from "../services/caption-shortener";
import { CaptionDispatch, type CaptionDispatchLimits } from "./caption-dispatch";
import type { CaptionFeed } from "./caption-feed";
import type { TrackWait } from "./track-wait";

export interface TranslationEnds {
  drained(failure: Option<ProviderError>): void;
  shortened(): void;
}

export interface TurnOff {
  byUser: boolean;
  restoreCaptions: boolean;
}

export interface TrackTranslationDeps extends CaptionDispatchLimits {
  surface: CaptionSurface;
  translator: BatchTranslator;
  capacity: ProviderCapacity;
  maxConcurrency: number;
  pause?: Pause;
}

export class TrackTranslation {
  private readonly pump: RequestPump<CaptionSentence>;
  private readonly shortener: CaptionShortener;
  private dispatch: CaptionDispatch | undefined;

  public constructor(
    private readonly captions: VideoCaptions,
    private readonly tracks: TranslatedTracks,
    private readonly feed: CaptionFeed,
    private readonly wait: TrackWait,
    private readonly ends: TranslationEnds,
    private readonly deps: TrackTranslationDeps,
  ) {
    this.pump = this.createPump();
    this.shortener = this.createShortener();
  }

  public start(source: CaptionTrack, whole = false): void {
    this.end();

    const track = this.tracks.open(source, {
      whole,
      gaveUpOn: (key) => this.pump.gaveUpOn(key),
    });
    const dispatch = new CaptionDispatch(track, this.pump, this.deps);

    this.captions.open(track);
    this.dispatch = dispatch;
    this.deps.surface.hideNative(true);
    this.feed.show();
    dispatch.rank(this.playheadMs());
    this.shortener.resume();

    if (dispatch.isDue()) this.captions.expectTranslation();
    else this.captions.showTranslated();

    this.feed.tellState();
    this.pump.schedule();
  }

  public end(): void {
    this.wait.cancel();
    this.pump.cancelAll();
    this.shortener.cancel();
    this.captions.closeTrack();
    this.dispatch = undefined;
    this.feed.clear();
  }

  public turnOff({ byUser, restoreCaptions }: TurnOff): void {
    if (!this.captions.isOn()) return;

    this.end();
    this.deps.surface.hideNative(false);

    if (restoreCaptions) this.deps.surface.restoreCaptions();

    this.captions.turnOff({ byUser });
    this.feed.tellState();
  }

  public follow(playheadMs: number): void {
    const { dispatch } = this;

    if (dispatch === undefined || dispatch.isAt(playheadMs)) return;

    dispatch.rank(playheadMs);
    this.pump.schedule();
    this.shortener.schedule();
  }

  public seek(playheadMs: number): void {
    const { dispatch } = this;

    if (dispatch === undefined) return;

    dispatch.rank(playheadMs);
    dispatch.abortFar();
    dispatch.leadAgain();
    this.shortener.cancel();

    if (this.captions.canTranslate() && dispatch.hasNearQueued()) {
      this.captions.expectTranslation();
      this.feed.tellState();
    }

    this.pump.schedule();
    this.shortener.schedule();
    this.settle();
  }

  public askWhole(): void {
    const { dispatch } = this;

    if (dispatch === undefined || !this.captions.canTranslate()) return;

    const { track } = dispatch;

    track.askWhole();

    for (const key of track.reopenMissed()) this.pump.forgive(key);

    dispatch.rank(this.playheadMs());
    this.pump.schedule();
    this.feed.tellTranscript();
  }

  public stopWhole(): void {
    const { dispatch } = this;

    if (dispatch === undefined) return;

    dispatch.track.stopWhole();
    dispatch.abortFar();
    this.shortener.cancel();
    this.shortener.schedule();
    this.settle();
  }

  public goOn(): boolean {
    this.shortener.schedule();

    if (this.dispatch?.isDue() !== true) return false;

    this.pump.schedule();

    return true;
  }

  public settle(): void {
    const track = this.captions.openTrack().toUndefined();

    if (track === undefined) return;

    const isDone = !track.hasPending() && !this.isStillChanging(track);

    if (isDone && this.deps.surface.playheadMs().isSome()) track.finish();

    this.feed.tellTranscript();
  }

  public transcript(): Option<Transcript> {
    return this.captions.openTrack().map((track) => ({
      videoId: track.source.videoId,
      source: track.source.language,
      target: track.target,
      lines: track.transcriptLines(),
      finishing: track.hasPending() ? track.isWhole() : this.isStillChanging(track),
    }));
  }

  public async whenIdle(): Promise<void> {
    await this.pump.whenIdle();
    await this.shortener.whenIdle();
  }

  private createPump(): RequestPump<CaptionSentence> {
    const { capacity, maxConcurrency, pause } = this.deps;

    return new RequestPump<CaptionSentence>(
      {
        canPump: () => this.captions.canTranslate(),
        take: (free) => this.dispatch?.take(free) ?? [],
        run: (sentences, scope) => this.translate(sentences, scope),
        leftOut: () => this.dispatch?.nearLeftOut() ?? [],
        requeue: (sentences, scope) => this.requeue(sentences, scope),
        keyOf: (sentence) => this.tracks.keyOf(sentence),
        drained: (failure) => this.ends.drained(failure),
      },
      { capacity, maxConcurrency, pause },
    );
  }

  private createShortener(): CaptionShortener {
    const { surface, translator, sentencesPerRequest } = this.deps;

    return new CaptionShortener(
      this.captions,
      this.feed,
      {
        shortenable: () =>
          this.captions.canTranslate() ? (this.dispatch?.shortenable() ?? []) : [],
        finished: () => this.ends.shortened(),
      },
      { surface, translator, sentencesPerRequest },
    );
  }

  private playheadMs(): number {
    return this.deps.surface.playheadMs().unwrapOr(0);
  }

  private isStillChanging(track: TranslatedTrack): boolean {
    return track.hasPreviews() || this.shortener.hasWork();
  }

  private requeue(sentences: CaptionSentence[], scope: RequestScope): void {
    if (this.pump.isCurrent(scope)) this.dispatch?.requeue(sentences);
  }

  private async translate(
    sentences: CaptionSentence[],
    scope: RequestScope,
  ): Promise<Result<void, ProviderError>> {
    const track = this.dispatch?.track;

    if (track === undefined) return Result.ok();

    const request = firstCaptionRequest(track, this.deps.surface.readBrief(), sentences);
    const result = await settle(
      this.deps.translator.translate(request, {
        signal: scope.signal,
        onOutcome: (outcome) => this.preview(track, sentences, outcome, scope),
      }),
    );

    if (result.isSuccess && this.isLive(track, scope)) {
      track.settle(sentences, result.getValue());
      this.shortener.resume();
    }

    track.dropPreviews(sentences);

    if (this.isOpen(track)) this.feed.show();

    if (result.isSuccess) this.shortener.schedule();

    return result.map(() => undefined);
  }

  private preview(
    track: TranslatedTrack,
    sentences: CaptionSentence[],
    outcome: SegmentOutcome,
    scope: RequestScope,
  ): void {
    const sentence = sentences.find((asked) => segmentIdOf(asked) === outcome.id);

    if (sentence === undefined || !this.isLive(track, scope)) return;

    this.pump.release(scope);
    track.preview(sentence, outcome);
    this.feed.show();
  }

  private isLive(track: TranslatedTrack, scope: RequestScope): boolean {
    return this.isOpen(track) && this.pump.isCurrent(scope) && !scope.signal.aborted;
  }

  private isOpen(track: TranslatedTrack): boolean {
    return track === this.dispatch?.track;
  }
}
