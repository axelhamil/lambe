import { Option } from "@lambe/kernel/option";
import { settle } from "@lambe/translation/application/dispatch/settle";
import type { BatchTranslator } from "@lambe/translation/application/ports/batch-translator";
import type { SegmentOutcome, SegmentRequest } from "@lambe/translation/domain/contract/segment";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { plainTextOf, toMarkup } from "@lambe/translation/domain/text/markup";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import {
  spreadTranslation,
  type TranslatedLines,
  textOfLines,
} from "../../domain/layout/caption-layout";
import { isTooFast, readableLength } from "../../domain/layout/reading-speed";
import type { CaptionLine } from "../../domain/playback/caption-timeline";
import { type CaptionSentence, segmentIdOf } from "../../domain/sentence/caption-sentence";
import { askedLength, isBetterShort } from "../../domain/shortening/caption-shortening";
import { captionRequest } from "../../domain/track/caption-request";
import type { ShownSentence, TranslatedTrack } from "../../domain/track/translated-track";
import type { CaptionSurface } from "../ports/caption-surface";
import type { CaptionFeed } from "../sessions/caption-feed";

export interface ShorteningWork {
  shortenable(): ShownSentence[];
  finished(): void;
}

export interface CaptionShortenerDeps {
  surface: CaptionSurface;
  translator: BatchTranslator;
  sentencesPerRequest: number;
}

function segmentOf({ sentence, lines }: ShownSentence): SegmentRequest {
  return {
    id: segmentIdOf(sentence),
    markup: toMarkup([{ kind: "text", text: sentence.text }]),
    shortening: {
      draft: toMarkup([{ kind: "text", text: textOfLines(lines) }]),
      maxLength: askedLength(sentence.slot),
    },
  };
}

function shorterLines(
  { sentence, lines }: ShownSentence,
  outcome: SegmentOutcome,
  target: LanguageCode,
): TranslatedLines {
  if (outcome.status !== "translated") return Option.none();

  const long = {
    source: sentence.text,
    text: textOfLines(lines),
    maxLength: readableLength(sentence.slot),
  };

  return plainTextOf(outcome.markup)
    .map((text) => spreadTranslation(sentence, text, target))
    .flatMap((shorter) =>
      isBetterShort(textOfLines(shorter), long, target) ? Option.some(shorter) : Option.none(),
    );
}

export class CaptionShortener {
  private readonly judged = new WeakSet<CaptionLine[]>();
  private running: AbortController | undefined;
  private suspended = false;
  private idle: Promise<void> = Promise.resolve();

  public constructor(
    private readonly captions: VideoCaptions,
    private readonly feed: CaptionFeed,
    private readonly work: ShorteningWork,
    private readonly deps: CaptionShortenerDeps,
  ) {}

  public schedule(): void {
    if (this.suspended || this.running !== undefined || this.nextBatch().length === 0) return;

    const controller = new AbortController();

    this.running = controller;
    this.idle = this.run(controller);
  }

  public hasWork(): boolean {
    if (this.suspended) return false;

    return this.running !== undefined || this.nextBatch().length > 0;
  }

  public resume(): void {
    this.suspended = false;
  }

  public cancel(): void {
    this.running?.abort();
    this.running = undefined;
  }

  public whenIdle(): Promise<void> {
    return this.idle;
  }

  private async run(controller: AbortController): Promise<void> {
    let batch = this.nextBatch();

    while (batch.length > 0 && (await this.shorten(batch, controller.signal)))
      batch = this.nextBatch();

    if (this.running !== controller) return;

    this.running = undefined;
    this.work.finished();
  }

  private nextBatch(): ShownSentence[] {
    return this.work
      .shortenable()
      .filter(({ sentence }) => this.isUpcoming(sentence))
      .filter(({ lines }) => !this.judged.has(lines) && isTooFast(lines))
      .slice(0, Math.max(1, this.deps.sentencesPerRequest));
  }

  private async shorten(batch: ShownSentence[], signal: AbortSignal): Promise<boolean> {
    const sentences = batch.map(({ sentence }) => sentence);
    const track = this.captions.openTrack().toUndefined();

    if (track === undefined) return false;

    const video = this.deps.surface.readBrief();
    const request = captionRequest(track, video, sentences, batch.map(segmentOf));
    const result = await settle(this.deps.translator.translate(request, { signal }));

    if (signal.aborted) return false;

    if (result.isFailure) {
      this.suspended = true;

      return false;
    }

    const outcomes = new Map(result.getValue().map((outcome) => [outcome.id, outcome]));

    for (const shown of batch) this.judge(track, shown, outcomes);

    return true;
  }

  private judge(
    track: TranslatedTrack,
    shown: ShownSentence,
    outcomes: Map<string, SegmentOutcome>,
  ): void {
    const { sentence, lines } = shown;

    if (!this.isUpcoming(sentence)) return;

    this.judged.add(lines);

    const shorter = Option.fromNullable(outcomes.get(segmentIdOf(sentence))).flatMap((outcome) =>
      shorterLines(shown, outcome, track.target),
    );

    if (shorter.isNone()) return;

    this.judged.add(shorter.unwrap());
    track.replace(sentence, shorter.unwrap());
    this.feed.show();
  }

  private isUpcoming(sentence: CaptionSentence): boolean {
    return this.deps.surface
      .playheadMs()
      .map((playheadMs) => sentence.slot.startMs > playheadMs)
      .unwrapOr(false);
  }
}
