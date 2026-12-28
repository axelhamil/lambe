import { Option } from "@lambe/kernel/option";
import { settle } from "@lambe/translation/application/dispatch/settle";
import type { BatchTranslator } from "@lambe/translation/application/ports/batch-translator";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { SegmentOutcome, SegmentRequest } from "@lambe/translation/domain/contract/segment";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { plainTextOf, toMarkup } from "@lambe/translation/domain/text/markup";
import {
  spreadTranslation,
  type TranslatedLines,
  textOfLines,
} from "../../domain/layout/caption-layout";
import { isTooFast, readableLength } from "../../domain/layout/reading-speed";
import type { CaptionLine } from "../../domain/playback/caption-timeline";
import type { CaptionSentence } from "../../domain/sentence/caption-sentence";
import { isBetterShort } from "../../domain/shortening/caption-shortening";

export interface ShownSentence {
  sentence: CaptionSentence;
  lines: CaptionLine[];
}

export interface ShorteningWork {
  upcoming(): ShownSentence[];
  isUpcoming(sentence: CaptionSentence): boolean;
  requestFor(sentences: CaptionSentence[], segments: SegmentRequest[]): Option<BatchRequest>;
  replace(sentence: CaptionSentence, lines: CaptionLine[]): void;
  finished(): void;
}

export interface CaptionShortenerDeps {
  translator: BatchTranslator;
  sentencesPerRequest: number;
}

const ASKED_LENGTH_RATIO = 0.9;

function askedLength(sentence: CaptionSentence): number {
  return Math.max(1, Math.floor(readableLength(sentence.slot) * ASKED_LENGTH_RATIO));
}

function segmentOf({ sentence, lines }: ShownSentence): SegmentRequest {
  return {
    id: `${sentence.index}`,
    markup: toMarkup([{ kind: "text", text: sentence.text }]),
    shortening: {
      draft: toMarkup([{ kind: "text", text: textOfLines(lines) }]),
      maxLength: askedLength(sentence),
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
      .upcoming()
      .filter(({ lines }) => !this.judged.has(lines) && isTooFast(lines))
      .slice(0, Math.max(1, this.deps.sentencesPerRequest));
  }

  private async shorten(batch: ShownSentence[], signal: AbortSignal): Promise<boolean> {
    const sentences = batch.map(({ sentence }) => sentence);
    const asked = this.work.requestFor(sentences, batch.map(segmentOf));

    if (asked.isNone()) return false;

    const request = asked.unwrap();
    const result = await settle(this.deps.translator.translate(request, { signal }));

    if (signal.aborted) return false;

    if (result.isFailure) {
      this.suspended = true;

      return false;
    }

    const outcomes = new Map(result.getValue().map((outcome) => [outcome.id, outcome]));

    for (const shown of batch) this.judge(shown, outcomes, request.target);

    return true;
  }

  private judge(
    shown: ShownSentence,
    outcomes: Map<string, SegmentOutcome>,
    target: LanguageCode,
  ): void {
    const { sentence, lines } = shown;

    if (!this.work.isUpcoming(sentence)) return;

    this.judged.add(lines);

    const shorter = Option.fromNullable(outcomes.get(`${sentence.index}`)).flatMap((outcome) =>
      shorterLines(shown, outcome, target),
    );

    if (shorter.isNone()) return;

    this.judged.add(shorter.unwrap());
    this.work.replace(sentence, shorter.unwrap());
  }
}
