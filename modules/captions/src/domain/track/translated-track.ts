import { Option } from "@lambe/kernel/option";
import type { KnownLine } from "@lambe/translation/domain/contract/content-brief";
import type { SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { plainTextOf } from "@lambe/translation/domain/text/markup";
import type { TranscriptLine, TranscriptStatus } from "../export/transcript";
import { spokenWordsOf } from "../export/video-terms";
import {
  captionLines,
  spreadOriginal,
  spreadTranslation,
  type TranslatedLines,
  textOfLines,
} from "../layout/caption-layout";
import type { CaptionLine } from "../playback/caption-timeline";
import { type CaptionSentence, segmentIdOf } from "../sentence/caption-sentence";
import { type CaptionTrack, trackSignature } from "../sentence/caption-track";
import { segmentSentences } from "../sentence/segmentation";

export type SettledSentences = Map<number, TranslatedLines>;

export interface ShownSentence {
  sentence: CaptionSentence;
  lines: CaptionLine[];
}

export interface TranslatedTrackProps {
  source: CaptionTrack;
  signature: string;
  serial: number;
  target: LanguageCode;
  settled: SettledSentences;
  whole: boolean;
  gaveUpOn(key: string): boolean;
}

export function requestKey(serial: number, sentence: CaptionSentence): string {
  return `${serial}:${sentence.id.value}`;
}

export class TranslatedTrack {
  public readonly source: CaptionTrack;
  public readonly target: LanguageCode;
  public readonly sentences: CaptionSentence[];
  public readonly spoken: ReadonlySet<string>;
  private readonly originals: CaptionLine[][];
  private readonly settled: SettledSentences;
  private readonly previews: SettledSentences = new Map();
  private whole: boolean;
  private final = false;

  public constructor(private readonly props: TranslatedTrackProps) {
    this.source = props.source;
    this.target = props.target;
    this.settled = props.settled;
    this.whole = props.whole;
    this.sentences = segmentSentences(props.source);
    this.spoken = spokenWordsOf(this.sentences.map(({ text }) => text));
    this.originals = this.sentences.map((sentence) =>
      spreadOriginal(sentence, props.source.language),
    );

    this.settleWhatStaysOriginal();
  }

  public isMadeFrom(source: CaptionTrack): boolean {
    return this.props.signature === trackSignature(source);
  }

  public keyOf(sentence: CaptionSentence): string {
    return requestKey(this.props.serial, sentence);
  }

  public isWhole(): boolean {
    return this.whole;
  }

  public isFinal(): boolean {
    return this.final;
  }

  public askWhole(): void {
    this.whole = true;
    this.final = false;
  }

  public stopWhole(): void {
    this.whole = false;

    if (!this.hasPending()) this.finish();
  }

  public finish(): void {
    this.final = true;
  }

  public awaitsTranslation(sentence: CaptionSentence): boolean {
    return !this.settled.has(sentence.index) && !this.gaveUpOn(sentence);
  }

  public isLeftOriginal(sentence: CaptionSentence): boolean {
    return !this.settled.has(sentence.index) && this.gaveUpOn(sentence);
  }

  public untranslatedCount(): number {
    if (this.isInTargetLanguage()) return 0;

    return this.sentences.filter(
      (sentence) => this.isLeftOriginal(sentence) || this.wasNotTranslated(sentence),
    ).length;
  }

  public preview(sentence: CaptionSentence, outcome: SegmentOutcome): void {
    this.previews.set(sentence.index, this.linesOf(sentence, outcome));
  }

  public hasPreviews(): boolean {
    return this.previews.size > 0;
  }

  public dropPreviews(sentences: CaptionSentence[]): void {
    for (const { index } of sentences) this.previews.delete(index);
  }

  public keepPreview(index: number): void {
    const shown = this.previews.get(index);

    if (shown?.isSome() && !this.settled.has(index)) this.settled.set(index, shown);
  }

  public settle(sentences: CaptionSentence[], outcomes: SegmentOutcome[]): void {
    const byId = new Map(outcomes.map((outcome) => [outcome.id, outcome]));

    for (const sentence of sentences) {
      if (this.settled.has(sentence.index)) continue;

      this.settled.set(sentence.index, this.linesOf(sentence, byId.get(segmentIdOf(sentence))));
    }
  }

  public replace({ index }: CaptionSentence, lines: CaptionLine[]): void {
    this.settled.set(index, Option.some(lines));
  }

  public reopenMissed(): string[] {
    const missed = this.sentences.filter((sentence) => this.statusOf(sentence) === "missed");

    for (const { index } of missed) this.settled.delete(index);

    return missed.map((sentence) => this.keyOf(sentence));
  }

  public settledLinesOf({ index }: CaptionSentence): Option<CaptionLine[]> {
    return this.settled.get(index) ?? Option.none();
  }

  public knownLinesBeside(asked: CaptionSentence[]): KnownLine[] {
    return this.sentences
      .filter((sentence) => !asked.includes(sentence))
      .flatMap((sentence) =>
        this.settledLinesOf(sentence)
          .map((lines) => [{ source: sentence.text, translation: textOfLines(lines) }])
          .unwrapOr([]),
      );
  }

  public shownLines(): CaptionLine[] {
    return captionLines(this.originals, new Map([...this.previews, ...this.settled]));
  }

  public shownLanguage(): LanguageCode {
    return this.isInTargetLanguage() ? this.source.language : this.target;
  }

  public transcriptLines(): TranscriptLine[] {
    return this.sentences.map((sentence) => ({
      startMs: sentence.startMs,
      endMs: sentence.endMs,
      text: this.shownTranslationOf(sentence).map(textOfLines).unwrapOr(sentence.text),
      status: this.statusOf(sentence),
    }));
  }

  public hasPending(): boolean {
    return this.sentences.some((sentence) => this.statusOf(sentence) === "pending");
  }

  private settleWhatStaysOriginal(): void {
    const isInTargetLanguage = this.isInTargetLanguage();

    for (const { index, sound } of this.sentences) {
      if (isInTargetLanguage || sound) this.settled.set(index, Option.none());
    }
  }

  private isInTargetLanguage(): boolean {
    return this.source.language.sharesPrimarySubtagWith(this.target);
  }

  private gaveUpOn(sentence: CaptionSentence): boolean {
    return this.props.gaveUpOn(this.keyOf(sentence));
  }

  private wasNotTranslated({ index, sound }: CaptionSentence): boolean {
    return !sound && this.settled.get(index)?.isNone() === true;
  }

  private statusOf(sentence: CaptionSentence): TranscriptStatus {
    if (this.shownTranslationOf(sentence).isSome()) return "translated";

    if (sentence.sound || this.isInTargetLanguage()) return "kept";

    return this.awaitsTranslation(sentence) ? "pending" : "missed";
  }

  private shownTranslationOf({ index }: CaptionSentence): TranslatedLines {
    return this.settled.get(index) ?? this.previews.get(index) ?? Option.none();
  }

  private linesOf(sentence: CaptionSentence, outcome: SegmentOutcome | undefined): TranslatedLines {
    if (outcome?.status !== "translated") return Option.none();

    return plainTextOf(outcome.markup).map((text) =>
      spreadTranslation(sentence, text, this.target),
    );
  }
}
