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
import { ViewStateSource } from "@lambe/translation/application/view-state";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { CaptionBrief, KnownLine } from "@lambe/translation/domain/contract/content-brief";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { SegmentOutcome, SegmentRequest } from "@lambe/translation/domain/contract/segment";
import {
  TranslationQueue,
  VISIBLE_MAIN_TEXT,
} from "@lambe/translation/domain/dispatch/translation-queue";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { plainTextOf, toMarkup } from "@lambe/translation/domain/text/markup";
import {
  type CaptionFile,
  type CaptionFileFormat,
  captionFile,
} from "../../domain/export/caption-file";
import type { Transcript, TranscriptLine, TranscriptStatus } from "../../domain/export/transcript";
import { knownLinesFor, spokenWordsOf, topicsOf } from "../../domain/export/video-terms";
import {
  captionLines,
  spreadOriginal,
  spreadTranslation,
  type TranslatedLines,
  textOfLines,
} from "../../domain/layout/caption-layout";
import { type CaptionError, liveVideo, noCaptions } from "../../domain/playback/caption-error";
import {
  type CaptionLine,
  currentIndex,
  type RankedSentence,
  rankSentences,
} from "../../domain/playback/caption-timeline";
import type { CaptionSentence } from "../../domain/sentence/caption-sentence";
import { type CaptionTrack, trackSignature } from "../../domain/sentence/caption-track";
import { segmentSentences } from "../../domain/sentence/segmentation";
import { jumpTarget, type SentenceJump } from "../../domain/sentence/sentence-jump";
import type { VideoId } from "../../domain/sentence/value-objects/video-id.vo";
import { canCheckMeaning } from "../../domain/shortening/caption-shortening";
import {
  type CaptionLoadError,
  type CaptionLoadFailure,
  captionLoadError,
} from "../caption-load-error";
import type { CaptionFailure } from "../caption-view-state";
import type { CaptionDisplay } from "../ports/caption-display";
import type { CaptionSurface, CaptionSurfaceListener } from "../ports/caption-surface";
import { CaptionShortener, type ShownSentence } from "../services/caption-shortener";

export interface CaptionTranslationDeps {
  surface: CaptionSurface;
  display: CaptionDisplay;
  translator: BatchTranslator;
  capacity: ProviderCapacity;
  target: LanguageCode;
  maxConcurrency: number;
  sentencesPerRequest: number;
  aheadMs: number;
  captionWaitMs?: number;
  captionRetryMs?: number;
  pause?: Pause;
}

interface Session {
  serial: number;
  track: CaptionTrack;
  signature: string;
  sentences: CaptionSentence[];
  spoken: ReadonlySet<string>;
  originals: CaptionLine[][];
  byKey: Map<string, CaptionSentence>;
  placements: Map<string, RankedSentence>;
  settled: Map<number, TranslatedLines>;
  previews: Map<number, TranslatedLines>;
  current: number;
  whole: boolean;
  final: boolean;
}

type CaptionRequest = BatchRequest & { brief: CaptionBrief };

const PRECEDING_SENTENCES = 2;

const CAPTION_WAIT_MS = 8000;

const CAPTION_RETRY_MS = 2000;

const FAILURE_RETRIES = 3;

const UNTRANSLATABLE = new Set<string>(["NO_CAPTIONS", "LIVE_VIDEO"]);

const REMEMBERED_TRACKS = 5;

function remember<V>(entries: Map<string, V>, key: string, value: V): void {
  entries.delete(key);
  entries.set(key, value);

  for (const oldest of entries.keys()) {
    if (entries.size <= REMEMBERED_TRACKS) return;

    entries.delete(oldest);
  }
}

function requestKey(serial: number, sentence: CaptionSentence): string {
  return `${serial}:${sentence.id.value}`;
}

function segmentOf(sentence: CaptionSentence): SegmentRequest {
  return {
    id: `${sentence.index}`,
    markup: toMarkup([{ kind: "text", text: sentence.text }]),
  };
}

function settlementOf(
  sentence: CaptionSentence,
  outcome: SegmentOutcome | undefined,
  target: LanguageCode,
): TranslatedLines {
  if (outcome?.status !== "translated") return Option.none();

  return plainTextOf(outcome.markup).map((text) => spreadTranslation(sentence, text, target));
}

function shownTranslationOf(
  { settled, previews }: Session,
  index: number,
): CaptionLine[] | undefined {
  return (settled.get(index) ?? previews.get(index))?.toUndefined();
}

function shownLinesOf({ originals, previews, settled }: Session): CaptionLine[] {
  return captionLines(originals, new Map([...previews, ...settled]));
}

function translatedLinesOf(session: Session, asked: CaptionSentence[]): KnownLine[] {
  return session.sentences
    .filter((sentence) => !asked.includes(sentence))
    .flatMap(({ index, text }) => {
      const lines = session.settled.get(index)?.toUndefined();

      return lines === undefined ? [] : [{ source: text, translation: textOfLines(lines) }];
    });
}

const hasPending = (lines: TranscriptLine[]): boolean =>
  lines.some(({ status }) => status === "pending");

export class CaptionTranslationService extends ViewStateSource<CaptionFailure> {
  private readonly queue = new TranslationQueue();
  private readonly tracks = new Map<string, CaptionTrack>();
  private readonly memory = new Map<string, Map<number, TranslatedLines>>();
  private readonly pump: RequestPump<CaptionSentence>;
  private readonly shortener: CaptionShortener;
  private readonly transcriptWatchers = new Set<() => void>();
  private session: Session | undefined;
  private sessions = 0;
  private active = false;
  private automatic = false;
  private leadPending = false;
  private wait: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;
  private retryPending = false;
  private silenceRetried = false;
  private target: LanguageCode;

  public constructor(private readonly deps: CaptionTranslationDeps) {
    super();
    this.target = deps.target;
    this.pump = new RequestPump<CaptionSentence>(
      {
        canPump: () => this.canPump(),
        take: (free) => this.takeNext(free),
        run: (sentences, scope) => this.process(sentences, scope),
        leftOut: () => this.nearLeftOut(),
        requeue: (sentences, scope) => this.requeue(sentences, scope),
        keyOf: (sentence) => requestKey(this.sessions, sentence),
        drained: (failure) => this.afterDrain(failure),
      },
      { capacity: deps.capacity, maxConcurrency: deps.maxConcurrency, pause: deps.pause },
    );
    this.shortener = new CaptionShortener(
      {
        upcoming: () => this.upcoming(),
        isUpcoming: (sentence) => this.isUpcoming(sentence),
        requestFor: (sentences, segments) =>
          Option.fromNullable(this.session).map((session) =>
            this.requestOf(session, sentences, segments),
          ),
        replace: (sentence, lines) => this.replace(sentence, lines),
        finished: () => {
          if (this.session !== undefined) this.settleTranscript(this.session);
        },
      },
      { translator: deps.translator, sentencesPerRequest: deps.sentencesPerRequest },
    );
  }

  public attach(): () => void {
    return this.deps.surface.watch(this.listener());
  }

  public listener(): CaptionSurfaceListener {
    return {
      onTrack: (track) => this.receiveTrack(track),
      onTrackFailure: (failure) => this.retryTrack(failure),
      onAd: (showing) => this.followAd(showing),
      onPlayhead: (ms, seeked) => this.followPlayhead(ms, seeked),
      onNavigate: (videoId) => this.navigate(videoId),
      onCaptionsOff: () => this.turnOff(false),
    };
  }

  public async toggle(): Promise<void> {
    if (this.active) return this.turnOff(true);

    this.active = true;
    this.automatic = false;
    this.begin(this.deps.surface.videoId(), () => this.deps.surface.loadCaptions());
  }

  public start(): boolean {
    const { surface } = this.deps;

    if (this.active || surface.isLive() || !surface.loadCaptions()) return false;

    this.active = true;
    this.automatic = true;
    this.begin(surface.videoId(), () => true);

    return true;
  }

  public stop(): void {
    this.turnOff(true);
  }

  public retry(): boolean {
    if (!this.active || this.views.current().kind !== "error") return false;

    this.automatic = false;

    const track = this.session?.track;

    if (track !== undefined) {
      this.startSession(track, this.session?.whole);

      return true;
    }

    this.begin(this.deps.surface.videoId(), () => this.deps.surface.reloadCaptions());

    return this.views.isShowingTranslation();
  }

  public jump(jump: SentenceJump): void {
    const { surface } = this.deps;
    const sentences = this.session?.sentences ?? [];
    const target = surface
      .playheadMs()
      .flatMap((playheadMs) => jumpTarget(sentences, playheadMs, jump));

    if (target.isSome()) surface.seekTo(target.unwrap());
  }

  public transcript(): Option<Transcript> {
    return Option.fromNullable(this.session).map((session) => {
      const lines = this.transcriptLinesOf(session);

      return {
        videoId: session.track.videoId,
        source: session.track.language,
        target: this.target,
        lines,
        finishing: this.isFinishing(session, lines),
      };
    });
  }

  public watchTranscript(watcher: () => void): () => void {
    this.transcriptWatchers.add(watcher);

    return () => {
      this.transcriptWatchers.delete(watcher);
    };
  }

  public captionFile(format: CaptionFileFormat): Option<CaptionFile> {
    return Option.fromNullable(this.session).map((session) =>
      captionFile({
        format,
        lines: shownLinesOf(session),
        title: this.deps.surface.readBrief().title,
        videoId: session.track.videoId,
        language: this.isInTargetLanguage(session.track) ? session.track.language : this.target,
      }),
    );
  }

  public translateWhole(): void {
    this.retry();

    const { session } = this;

    if (session === undefined || !this.canPump()) return;

    session.whole = true;
    session.final = false;
    this.forgiveMissed(session);
    this.rank(session, this.deps.surface.playheadMs().unwrapOr(0));
    this.pump.schedule();
    this.tellTranscript();
  }

  public stopWhole(): void {
    const { session } = this;

    if (session === undefined) return;

    session.whole = false;
    session.final ||= !hasPending(this.transcriptLinesOf(session));
    this.abortFar(session);
    this.shortener.cancel();
    this.shortener.schedule();
    this.settleTranscript(session);
  }

  public retarget(target: LanguageCode): void {
    if (target.value === this.target.value) return;

    this.target = target;
    this.memory.clear();

    const track = this.session?.track;

    if (track !== undefined) this.startSession(track);
  }

  public async whenIdle(): Promise<void> {
    await this.pump.whenIdle();
    await this.shortener.whenIdle();
  }

  private receiveTrack(track: CaptionTrack): void {
    remember(this.tracks, track.videoId.value, track);

    if (!this.active || this.session?.signature === trackSignature(track)) return;

    if (this.deps.surface.isLive()) return;

    this.startSession(track);
  }

  private startKnownTrack(videoId: Option<VideoId>): void {
    const track = videoId.flatMap((id) => Option.fromNullable(this.tracks.get(id.value)));

    if (track.isSome()) this.startSession(track.unwrap());
  }

  private navigate(videoId: Option<VideoId>): void {
    this.endSession();

    if (!this.active) return;

    if (videoId.isNone()) {
      this.deps.surface.hideNative(false);

      return;
    }

    this.begin(videoId, () => this.deps.surface.loadCaptions());
  }

  private begin(videoId: Option<VideoId>, load: () => boolean): void {
    if (this.deps.surface.isLive()) {
      this.giveUp();

      return;
    }

    const available = load();

    this.deps.surface.hideNative(true);
    this.views.set({ kind: "translating" });
    this.startKnownTrack(videoId);
    this.awaitTrack(available);
  }

  private awaitTrack(available: boolean): void {
    if (this.session !== undefined) return;

    this.failures = 0;
    this.silenceRetried = false;

    if (this.deps.surface.adShowing()) return;

    if (!available) {
      this.giveUp();

      return;
    }

    this.expectTrack();
  }

  private expectTrack(): void {
    this.stopWaiting();
    this.wait = setTimeout(() => this.onSilence(), this.deps.captionWaitMs ?? CAPTION_WAIT_MS);
  }

  private onSilence(): void {
    if (this.silenceRetried) {
      this.giveUp();
      return;
    }

    this.silenceRetried = true;
    this.askAgain();
  }

  private retryTrack(failure: CaptionLoadFailure): void {
    if (!this.isAwaitingTrack() || this.retryPending || this.deps.surface.adShowing()) return;

    if (this.failures === FAILURE_RETRIES) {
      this.giveUp(captionLoadError(failure));
      return;
    }

    const delay = (this.deps.captionRetryMs ?? CAPTION_RETRY_MS) * 2 ** this.failures;

    this.failures += 1;
    this.stopWaiting();
    this.retryPending = true;
    this.wait = setTimeout(() => this.askAgain(), delay);
  }

  private askAgain(): void {
    this.retryPending = false;

    if (!this.deps.surface.reloadCaptions()) {
      this.giveUp();
      return;
    }

    this.expectTrack();
  }

  private followAd(showing: boolean): void {
    if (!this.isAwaitingTrack()) return;

    if (showing) {
      this.stopWaiting();
      return;
    }

    this.askAgain();
  }

  private isAwaitingTrack(): boolean {
    return this.session === undefined && this.views.current().kind === "translating";
  }

  private stopWaiting(): void {
    clearTimeout(this.wait);
    this.wait = undefined;
    this.retryPending = false;
  }

  private giveUp(failure: CaptionError | CaptionLoadError = noCaptions()): void {
    if (!this.active || this.session !== undefined) return;

    const error = this.deps.surface.isLive() ? liveVideo() : failure;

    if (this.automatic && UNTRANSLATABLE.has(error.code)) {
      this.stop();

      return;
    }

    this.stopWaiting();
    this.deps.surface.hideNative(false);
    this.views.set({ kind: "error", error });
  }

  private turnOff(restore: boolean): void {
    if (!this.active) return;

    this.active = false;
    this.endSession();
    this.deps.surface.hideNative(false);

    if (restore) this.deps.surface.restoreCaptions();

    this.views.set({ kind: "original" });
  }

  private endSession(): void {
    this.stopWaiting();
    this.pump.cancelAll();
    this.shortener.cancel();

    for (const sentence of this.session?.sentences ?? []) this.queue.drop(sentence.id);

    this.session = undefined;
    this.deps.display.clear();
    this.tellTranscript();
  }

  private startSession(track: CaptionTrack, whole = false): void {
    this.endSession();

    const sentences = segmentSentences(track);
    const signature = trackSignature(track);
    const settled = this.memory.get(signature) ?? new Map<number, TranslatedLines>();

    remember(this.memory, signature, settled);

    const sameLanguage = this.isInTargetLanguage(track);

    for (const sentence of sentences) {
      if (sameLanguage || sentence.sound) settled.set(sentence.index, Option.none());
    }

    this.sessions += 1;

    const session: Session = {
      serial: this.sessions,
      track,
      signature,
      sentences,
      spoken: spokenWordsOf(sentences.map(({ text }) => text)),
      originals: sentences.map((sentence) => spreadOriginal(sentence, track.language)),
      byKey: new Map(sentences.map((sentence) => [sentence.id.value, sentence])),
      placements: new Map(),
      settled,
      previews: new Map(),
      current: 0,
      whole,
      final: false,
    };

    this.session = session;
    this.deps.surface.hideNative(true);
    this.show(session);
    this.rank(session, this.deps.surface.playheadMs().unwrapOr(0));
    this.leadPending = true;
    this.shortener.resume();
    this.views.set({ kind: this.isDue(session) ? "translating" : "translated" });
    this.pump.schedule();
  }

  private followPlayhead(ms: Option<number>, seeked: boolean): void {
    const session = this.session;

    if (!this.active || session === undefined || ms.isNone()) return;

    const playhead = ms.unwrap();

    if (!seeked && currentIndex(session.sentences, playhead) === session.current) return;

    this.rank(session, playhead);

    if (seeked) {
      this.abortFar(session);
      this.leadPending = true;
      this.shortener.cancel();

      if (this.canPump() && this.queue.holds(VISIBLE_MAIN_TEXT))
        this.views.set({ kind: "translating" });
    }

    this.pump.schedule();
    this.shortener.schedule();

    if (seeked) this.settleTranscript(session);
  }

  private abortFar(session: Session): void {
    const aborted = this.pump.abortWhere(
      (keys) => !keys.some((key) => session.placements.get(key)?.rank === 0),
    );

    for (const key of aborted) this.keepShown(session, session.placements.get(key)?.index);
  }

  private keepShown({ settled, previews }: Session, index: number | undefined): void {
    if (index === undefined || settled.has(index)) return;

    const shown = previews.get(index);

    if (shown?.isSome()) settled.set(index, shown);
  }

  private isFinishing(session: Session, lines: TranscriptLine[]): boolean {
    return hasPending(lines) ? session.whole : this.isStillChanging(session);
  }

  private isStillChanging({ previews }: Session): boolean {
    return previews.size > 0 || this.shortener.hasWork();
  }

  private settleTranscript(session: Session): void {
    const isDone = !hasPending(this.transcriptLinesOf(session)) && !this.isStillChanging(session);

    session.final ||= isDone && this.deps.surface.playheadMs().isSome();
    this.tellTranscript();
  }

  private rank(session: Session, playheadMs: number): void {
    session.current = currentIndex(session.sentences, playheadMs);

    for (const placement of rankSentences(session.sentences, playheadMs, this.deps.aheadMs)) {
      const sentence = session.sentences[placement.index];

      if (sentence === undefined) continue;

      const key = requestKey(session.serial, sentence);

      session.placements.set(key, placement);

      if (!this.pump.isInFlight(key)) this.enqueue(session, sentence);
    }
  }

  private enqueue(session: Session, sentence: CaptionSentence): void {
    const placement = session.placements.get(requestKey(session.serial, sentence));

    if (session !== this.session || placement === undefined) return;

    if (session.settled.has(sentence.index) || this.isLeftOriginal(session, sentence)) return;

    this.queue.enqueue(sentence.id, placement.rank, "main", placement.position);
  }

  private requeue(sentences: CaptionSentence[], scope: RequestScope): void {
    const { session } = this;

    if (session === undefined || !this.pump.isCurrent(scope)) return;

    for (const sentence of sentences) this.enqueue(session, sentence);
  }

  private isLeftOriginal(session: Session, sentence: CaptionSentence): boolean {
    return (
      !session.settled.has(sentence.index) &&
      this.pump.gaveUpOn(requestKey(session.serial, sentence))
    );
  }

  private nearLeftOut(): CaptionSentence[] {
    const { session } = this;

    if (session === undefined || this.isDue(session)) return [];

    return session.sentences.filter(
      (sentence) => this.isLeftOriginal(session, sentence) && this.isNear(session, sentence),
    );
  }

  private untranslatedCount(session: Session): number {
    if (this.isInTargetLanguage(session.track)) return 0;

    return session.sentences.filter(
      (sentence) =>
        this.isLeftOriginal(session, sentence) || this.wasNotTranslated(session, sentence),
    ).length;
  }

  private wasNotTranslated({ settled }: Session, { index, sound }: CaptionSentence): boolean {
    return !sound && settled.get(index)?.isNone() === true;
  }

  private isInTargetLanguage({ language }: CaptionTrack): boolean {
    return language.sharesPrimarySubtagWith(this.target);
  }

  private show(session: Session): void {
    this.deps.display.update(shownLinesOf(session));
    this.tellTranscript();
  }

  private tellTranscript(): void {
    for (const watcher of this.transcriptWatchers) watcher();
  }

  private transcriptLinesOf(session: Session): TranscriptLine[] {
    return session.sentences.map((sentence) => {
      const { index, startMs, endMs, text } = sentence;
      const lines = shownTranslationOf(session, index);

      return {
        startMs,
        endMs,
        text: lines === undefined ? text : textOfLines(lines),
        status: this.statusOf(session, sentence),
      };
    });
  }

  private statusOf(session: Session, sentence: CaptionSentence): TranscriptStatus {
    if (shownTranslationOf(session, sentence.index) !== undefined) return "translated";

    if (sentence.sound || this.isInTargetLanguage(session.track)) return "kept";

    return session.settled.has(sentence.index) || this.isLeftOriginal(session, sentence)
      ? "missed"
      : "pending";
  }

  private forgiveMissed(session: Session): void {
    for (const sentence of session.sentences) {
      if (this.statusOf(session, sentence) !== "missed") continue;

      session.settled.delete(sentence.index);
      this.pump.forgive(requestKey(session.serial, sentence));
    }
  }

  private isDue(session: Session): boolean {
    return session.whole ? this.queue.size() > 0 : this.queue.holds(VISIBLE_MAIN_TEXT);
  }

  private canPump(): boolean {
    if (!this.active || this.session === undefined) return false;

    return this.views.isShowingTranslation();
  }

  private takeNext(free: number): CaptionSentence[][] {
    const session = this.session;

    if (session === undefined) return [];

    const lead = this.takeLead(session);

    if (lead.isSome()) return [[lead.unwrap()]];

    const requests: CaptionSentence[][] = [];

    while (requests.length < free && this.isDue(session)) {
      const ids = this.queue.take(Math.max(1, this.deps.sentencesPerRequest));

      requests.push(ids.flatMap((id) => session.byKey.get(id.value) ?? []));
    }

    return requests;
  }

  private takeLead(session: Session): Option<CaptionSentence> {
    if (!this.leadPending) return Option.none();

    this.leadPending = false;

    const sentence = session.sentences.slice(session.current).find((candidate) => !candidate.sound);

    if (sentence === undefined || session.settled.has(sentence.index)) return Option.none();

    if (this.isLeftOriginal(session, sentence)) return Option.none();

    if (this.pump.isInFlight(requestKey(session.serial, sentence))) return Option.none();

    this.queue.drop(sentence.id);
    this.pump.lead();

    return Option.some(sentence);
  }

  private async process(
    sentences: CaptionSentence[],
    scope: RequestScope,
  ): Promise<Result<void, ProviderError>> {
    const session = this.session;

    if (session === undefined) return Result.ok();

    const live = (): boolean =>
      session === this.session && this.pump.isCurrent(scope) && !scope.signal.aborted;
    const bySegment = new Map(sentences.map((sentence) => [`${sentence.index}`, sentence]));

    const result = await settle(
      this.deps.translator.translate(this.firstRequestOf(session, sentences), {
        signal: scope.signal,
        onOutcome: (outcome) => {
          const sentence = bySegment.get(outcome.id);

          if (!live() || sentence === undefined) return;

          this.pump.release(scope);
          session.previews.set(sentence.index, settlementOf(sentence, outcome, this.target));
          this.show(session);
        },
      }),
    );

    if (live() && result.isSuccess) {
      this.settleSentences(session, sentences, result.getValue());
      this.shortener.resume();
    }

    this.dropPreviews(session, sentences);

    if (result.isSuccess) this.shortener.schedule();

    return result.map(() => undefined);
  }

  private firstRequestOf(session: Session, sentences: CaptionSentence[]): BatchRequest {
    const request = this.requestOf(session, sentences, sentences.map(segmentOf));
    const known = knownLinesFor({
      asked: sentences.map(({ text }) => text),
      topics: request.brief.topics,
      known: translatedLinesOf(session, sentences),
    });

    return { ...request, brief: { ...request.brief, known } };
  }

  private requestOf(
    session: Session,
    sentences: CaptionSentence[],
    segments: SegmentRequest[],
  ): CaptionRequest {
    return {
      segments,
      source: Option.some(session.track.language),
      target: this.target,
      brief: this.briefFor(session, sentences),
      cachePolicy: "use",
    };
  }

  private briefFor(session: Session, sentences: CaptionSentence[]): CaptionBrief {
    const first = sentences[0]?.index ?? 0;
    const video = this.deps.surface.readBrief();

    return {
      kind: "captions",
      videoId: session.track.videoId.value,
      host: video.host,
      generated: session.track.generated,
      topics: topicsOf(video, session.spoken),
      preceding: session.sentences
        .slice(Math.max(0, first - PRECEDING_SENTENCES), first)
        .map((sentence) => sentence.text),
      known: [],
    };
  }

  private settleSentences(
    session: Session,
    sentences: CaptionSentence[],
    outcomes: SegmentOutcome[],
  ): void {
    const byId = new Map(outcomes.map((outcome) => [outcome.id, outcome]));

    for (const sentence of sentences) {
      if (session.settled.has(sentence.index)) continue;

      session.settled.set(
        sentence.index,
        settlementOf(sentence, byId.get(`${sentence.index}`), this.target),
      );
    }
  }

  private upcoming(): ShownSentence[] {
    const { session } = this;

    if (session === undefined || session.final) return [];

    if (!this.canPump() || !canCheckMeaning(this.target)) return [];

    if (this.pump.hasStopped() || this.isNearWindowPending(session)) return [];

    return session.sentences.flatMap((sentence) => {
      if (!session.whole && !this.isNear(session, sentence)) return [];

      const lines = session.settled.get(sentence.index)?.toUndefined();

      return lines !== undefined && this.isUpcoming(sentence) ? [{ sentence, lines }] : [];
    });
  }

  private isUpcoming(sentence: CaptionSentence): boolean {
    return this.deps.surface
      .playheadMs()
      .map((playheadMs) => sentence.slot.startMs > playheadMs)
      .unwrapOr(false);
  }

  private isNear(session: Session, sentence: CaptionSentence): boolean {
    return session.placements.get(requestKey(session.serial, sentence))?.rank === 0;
  }

  private isNearWindowPending(session: Session): boolean {
    return session.sentences.some(
      (sentence) =>
        this.isNear(session, sentence) &&
        !session.settled.has(sentence.index) &&
        !this.isLeftOriginal(session, sentence),
    );
  }

  private replace(sentence: CaptionSentence, lines: CaptionLine[]): void {
    const { session } = this;

    if (session === undefined) return;

    session.settled.set(sentence.index, Option.some(lines));
    this.show(session);
  }

  private dropPreviews(session: Session, sentences: CaptionSentence[]): void {
    for (const sentence of sentences) session.previews.delete(sentence.index);

    if (session === this.session) this.show(session);
  }

  private afterDrain(failure: Option<ProviderError>): void {
    if (failure.isSome()) {
      if (this.active) this.views.set({ kind: "error", error: failure.unwrap() });

      return;
    }

    this.shortener.schedule();

    const { session } = this;

    if (session === undefined) return;

    if (this.isDue(session)) {
      this.pump.schedule();

      return;
    }

    this.views.complete(this.untranslatedCount(session));
    this.settleTranscript(session);
  }
}
