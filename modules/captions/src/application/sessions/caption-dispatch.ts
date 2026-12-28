import { Option } from "@lambe/kernel/option";
import type { RequestPump } from "@lambe/translation/application/dispatch/request-pump";
import {
  TranslationQueue,
  VISIBLE_MAIN_TEXT,
} from "@lambe/translation/domain/dispatch/translation-queue";
import {
  currentIndex,
  type RankedSentence,
  rankSentences,
} from "../../domain/playback/caption-timeline";
import type { CaptionSentence } from "../../domain/sentence/caption-sentence";
import { canCheckMeaning } from "../../domain/shortening/caption-shortening";
import type { ShownSentence, TranslatedTrack } from "../../domain/track/translated-track";

export interface CaptionDispatchLimits {
  sentencesPerRequest: number;
  aheadMs: number;
}

export class CaptionDispatch {
  private readonly queue = new TranslationQueue();
  private readonly placements = new Map<string, RankedSentence>();
  private readonly byId: Map<string, CaptionSentence>;
  private current = 0;
  private leadPending = true;

  public constructor(
    public readonly track: TranslatedTrack,
    private readonly pump: RequestPump<CaptionSentence>,
    private readonly limits: CaptionDispatchLimits,
  ) {
    this.byId = new Map(track.sentences.map((sentence) => [sentence.id.value, sentence]));
  }

  public isAt(playheadMs: number): boolean {
    return currentIndex(this.track.sentences, playheadMs) === this.current;
  }

  public rank(playheadMs: number): void {
    const { sentences } = this.track;

    this.current = currentIndex(sentences, playheadMs);

    for (const placement of rankSentences(sentences, playheadMs, this.limits.aheadMs)) {
      const sentence = sentences[placement.index];

      if (sentence === undefined) continue;

      const key = this.track.keyOf(sentence);

      this.placements.set(key, placement);

      if (!this.pump.isInFlight(key)) this.enqueue(sentence);
    }
  }

  public leadAgain(): void {
    this.leadPending = true;
  }

  public requeue(sentences: CaptionSentence[]): void {
    for (const sentence of sentences) this.enqueue(sentence);
  }

  public abortFar(): void {
    const aborted = this.pump.abortWhere((keys) => !keys.some((key) => this.isNearKey(key)));

    for (const key of aborted) {
      const placement = this.placements.get(key);

      if (placement !== undefined) this.track.keepPreview(placement.index);
    }
  }

  public take(free: number): CaptionSentence[][] {
    const lead = this.takeLead();

    if (lead.isSome()) return [[lead.unwrap()]];

    const requests: CaptionSentence[][] = [];

    while (requests.length < free && this.isDue()) requests.push(this.nextRequest());

    return requests;
  }

  public isDue(): boolean {
    return this.track.isWhole() ? this.queue.size() > 0 : this.hasNearQueued();
  }

  public hasNearQueued(): boolean {
    return this.queue.holds(VISIBLE_MAIN_TEXT);
  }

  public nearLeftOut(): CaptionSentence[] {
    if (this.isDue()) return [];

    return this.track.sentences.filter(
      (sentence) => this.track.isLeftOriginal(sentence) && this.isNear(sentence),
    );
  }

  public shortenable(): ShownSentence[] {
    if (this.track.isFinal() || !canCheckMeaning(this.track.target)) return [];

    if (this.pump.hasStopped() || this.isNearPending()) return [];

    return this.inReach().flatMap((sentence) =>
      this.track
        .settledLinesOf(sentence)
        .map((lines) => [{ sentence, lines }])
        .unwrapOr([]),
    );
  }

  private isNearPending(): boolean {
    return this.track.sentences.some(
      (sentence) => this.isNear(sentence) && this.track.awaitsTranslation(sentence),
    );
  }

  private inReach(): CaptionSentence[] {
    if (this.track.isWhole()) return this.track.sentences;

    return this.track.sentences.filter((sentence) => this.isNear(sentence));
  }

  private enqueue(sentence: CaptionSentence): void {
    const placement = this.placements.get(this.track.keyOf(sentence));

    if (placement === undefined || !this.track.awaitsTranslation(sentence)) return;

    this.queue.enqueue(sentence.id, placement.rank, "main", placement.position);
  }

  private nextRequest(): CaptionSentence[] {
    const ids = this.queue.take(Math.max(1, this.limits.sentencesPerRequest));

    return ids.flatMap((id) => this.byId.get(id.value) ?? []);
  }

  private takeLead(): Option<CaptionSentence> {
    if (!this.leadPending) return Option.none();

    this.leadPending = false;

    const lead = this.track.sentences.slice(this.current).find(({ sound }) => !sound);

    if (lead === undefined || !this.track.awaitsTranslation(lead)) return Option.none();

    if (this.pump.isInFlight(this.track.keyOf(lead))) return Option.none();

    this.queue.drop(lead.id);
    this.pump.lead();

    return Option.some(lead);
  }

  private isNear(sentence: CaptionSentence): boolean {
    return this.isNearKey(this.track.keyOf(sentence));
  }

  private isNearKey(key: string): boolean {
    return this.placements.get(key)?.rank === 0;
  }
}
