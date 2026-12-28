import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { Pause } from "@lambe/translation/application/dispatch/pause";
import {
  RequestPump,
  type RequestScope,
} from "@lambe/translation/application/dispatch/request-pump";
import { settle } from "@lambe/translation/application/dispatch/settle";
import type { BatchTranslator } from "@lambe/translation/application/ports/batch-translator";
import type { ProviderCapacity } from "@lambe/translation/application/ports/provider-capacity";
import type { ViewStateStore } from "@lambe/translation/application/view-state";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { Transcript } from "../../domain/export/transcript";
import { type CaptionSentence, segmentIdOf } from "../../domain/sentence/caption-sentence";
import { type CaptionTrack, trackSignature } from "../../domain/sentence/caption-track";
import { firstCaptionRequest } from "../../domain/track/caption-request";
import { RecentTracks } from "../../domain/track/recent-tracks";
import {
  requestKey,
  type SettledSentences,
  TranslatedTrack,
} from "../../domain/track/translated-track";
import type { CaptionFailure } from "../caption-view-state";
import { CaptionShortener } from "../services/caption-shortener";
import { CaptionDispatch, type CaptionDispatchLimits } from "./caption-dispatch";
import { CaptionFeed, type CaptionFeedDeps } from "./caption-feed";

export interface TrackTranslationDeps extends CaptionFeedDeps, CaptionDispatchLimits {
  translator: BatchTranslator;
  capacity: ProviderCapacity;
  target: LanguageCode;
  maxConcurrency: number;
  pause?: Pause;
}

export class TrackTranslation {
  private readonly memory = new RecentTracks<SettledSentences>();
  private readonly pump: RequestPump<CaptionSentence>;
  private readonly shortener: CaptionShortener;
  private readonly feed: CaptionFeed;
  private open: CaptionDispatch | undefined;
  private serial = 0;
  private target: LanguageCode;

  public constructor(
    private readonly views: ViewStateStore<CaptionFailure>,
    private readonly deps: TrackTranslationDeps,
  ) {
    this.target = deps.target;
    this.pump = this.createPump();
    this.shortener = this.createShortener();
    this.feed = new CaptionFeed(this.shortener, deps);
  }

  public current(): Option<TranslatedTrack> {
    return Option.fromNullable(this.open?.track);
  }

  public start(source: CaptionTrack, whole = false): void {
    this.end();

    const track = this.trackOf(source, whole);
    const dispatch = new CaptionDispatch(track, this.pump, this.deps);

    this.open = dispatch;
    this.deps.surface.hideNative(true);
    this.feed.show(track);
    dispatch.rank(this.playheadMs());
    this.shortener.resume();
    this.views.set({ kind: dispatch.isDue() ? "translating" : "translated" });
    this.pump.schedule();
  }

  public end(): void {
    this.pump.cancelAll();
    this.shortener.cancel();
    this.open = undefined;
    this.feed.clear();
  }

  public isInto(target: LanguageCode): boolean {
    return target.value === this.target.value;
  }

  public retarget(target: LanguageCode): void {
    this.target = target;
    this.memory.forgetAll();
  }

  public follow(playheadMs: number): void {
    const { open } = this;

    if (open === undefined || open.isAt(playheadMs)) return;

    open.rank(playheadMs);
    this.pump.schedule();
    this.shortener.schedule();
  }

  public seek(playheadMs: number): void {
    const { open } = this;

    if (open === undefined) return;

    open.rank(playheadMs);
    open.abortFar();
    open.leadAgain();
    this.shortener.cancel();

    if (this.canPump() && open.hasNearQueued()) this.views.set({ kind: "translating" });

    this.pump.schedule();
    this.shortener.schedule();
    this.feed.settle(open.track);
  }

  public askWhole(): void {
    const { open } = this;

    if (open === undefined || !this.canPump()) return;

    const { track } = open;

    track.askWhole();

    for (const key of track.reopenMissed()) this.pump.forgive(key);

    open.rank(this.playheadMs());
    this.pump.schedule();
    this.feed.tell();
  }

  public stopWhole(): void {
    const { open } = this;

    if (open === undefined) return;

    open.track.stopWhole();
    open.abortFar();
    this.shortener.cancel();
    this.shortener.schedule();
    this.feed.settle(open.track);
  }

  public transcript(): Option<Transcript> {
    return this.current().map((track) => this.feed.transcriptOf(track));
  }

  public watchTranscript(watcher: () => void): () => void {
    return this.feed.watch(watcher);
  }

  public async whenIdle(): Promise<void> {
    await this.pump.whenIdle();
    await this.shortener.whenIdle();
  }

  private createPump(): RequestPump<CaptionSentence> {
    const { capacity, maxConcurrency, pause } = this.deps;

    return new RequestPump<CaptionSentence>(
      {
        canPump: () => this.canPump(),
        take: (free) => this.open?.take(free) ?? [],
        run: (sentences, scope) => this.translate(sentences, scope),
        leftOut: () => this.open?.nearLeftOut() ?? [],
        requeue: (sentences, scope) => this.requeue(sentences, scope),
        keyOf: (sentence) => requestKey(this.serial, sentence),
        drained: (failure) => this.afterDrain(failure),
      },
      { capacity, maxConcurrency, pause },
    );
  }

  private createShortener(): CaptionShortener {
    const { surface, translator, sentencesPerRequest } = this.deps;

    return new CaptionShortener(
      {
        shortenable: () => (this.canPump() ? (this.open?.shortenable() ?? []) : []),
        track: () => this.current(),
        replaced: (track) => this.feed.show(track),
        finished: () => {
          if (this.open !== undefined) this.feed.settle(this.open.track);
        },
      },
      { surface, translator, sentencesPerRequest },
    );
  }

  private trackOf(source: CaptionTrack, whole: boolean): TranslatedTrack {
    const signature = trackSignature(source);
    const settled = this.memory.get(signature).unwrapOr(new Map());

    this.memory.remember(signature, settled);
    this.serial += 1;

    return new TranslatedTrack({
      source,
      signature,
      serial: this.serial,
      target: this.target,
      settled,
      whole,
      gaveUpOn: (key) => this.pump.gaveUpOn(key),
    });
  }

  private playheadMs(): number {
    return this.deps.surface.playheadMs().unwrapOr(0);
  }

  private canPump(): boolean {
    return this.open !== undefined && this.views.isShowingTranslation();
  }

  private requeue(sentences: CaptionSentence[], scope: RequestScope): void {
    if (this.pump.isCurrent(scope)) this.open?.requeue(sentences);
  }

  private async translate(
    sentences: CaptionSentence[],
    scope: RequestScope,
  ): Promise<Result<void, ProviderError>> {
    const track = this.open?.track;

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

    if (this.isOpen(track)) this.feed.show(track);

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
    this.feed.show(track);
  }

  private isLive(track: TranslatedTrack, scope: RequestScope): boolean {
    return this.isOpen(track) && this.pump.isCurrent(scope) && !scope.signal.aborted;
  }

  private isOpen(track: TranslatedTrack): boolean {
    return track === this.open?.track;
  }

  private afterDrain(failure: Option<ProviderError>): void {
    if (failure.isSome()) {
      if (this.views.current().kind !== "original")
        this.views.set({ kind: "error", error: failure.unwrap() });

      return;
    }

    this.shortener.schedule();

    const { open } = this;

    if (open === undefined) return;

    if (open.isDue()) {
      this.pump.schedule();

      return;
    }

    this.views.complete(open.track.untranslatedCount());
    this.feed.settle(open.track);
  }
}
