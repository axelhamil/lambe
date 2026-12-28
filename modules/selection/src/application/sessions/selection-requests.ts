import { Option } from "@lambe/kernel/option";
import type { Result } from "@lambe/kernel/result";
import type { Pause } from "@lambe/translation/application/dispatch/pause";
import { RequestPump } from "@lambe/translation/application/dispatch/request-pump";
import { settle } from "@lambe/translation/application/dispatch/settle";
import type { BatchTranslator } from "@lambe/translation/application/ports/batch-translator";
import type { ProviderCapacity } from "@lambe/translation/application/ports/provider-capacity";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { SegmentDraft, SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import {
  type ChosenSelection,
  SelectionTranslation,
} from "../../domain/selection-translation/selection-translation.aggregate";
import type { SelectionView } from "../../domain/selection-translation/selection-view";
import type { Paragraph } from "../../domain/text/paragraphs";
import type { SelectionLanguages } from "../services/selection-languages";

export interface SelectionRequest extends ChosenSelection {
  brief: PageBrief;
  maxConcurrency: number;
  maxSegmentsPerRequest: number;
}

export interface SelectionRequestsDeps {
  translator: BatchTranslator;
  capacity: ProviderCapacity;
  languages: SelectionLanguages;
  pause?: Pause;
}

export class SelectionRequests {
  private readonly translation: SelectionTranslation;
  private readonly pump: RequestPump<Paragraph>;
  private queue: Paragraph[] = [];
  private source: Option<LanguageCode> = Option.none();

  public constructor(
    private readonly deps: SelectionRequestsDeps,
    private readonly request: SelectionRequest,
    private readonly onChange: (view: SelectionView) => void,
  ) {
    this.translation = SelectionTranslation.create(request);
    this.pump = new RequestPump<Paragraph>(
      {
        canPump: () => !this.translation.isOver(),
        take: (free) => this.take(free),
        run: (paragraphs, { signal }) => this.send(paragraphs, signal),
        leftOut: () => this.leftOut(),
        requeue: (paragraphs) => this.requeue(paragraphs),
        keyOf: ({ id }) => id,
        drained: (failure) => this.end(failure),
      },
      { capacity: deps.capacity, maxConcurrency: request.maxConcurrency, pause: deps.pause },
    );
  }

  public async start(): Promise<void> {
    this.show();
    await this.chooseParagraphs();

    if (this.translation.isOver()) return this.show();

    this.queue = this.translation.remaining();
    this.pump.schedule();
    await this.pump.whenIdle();
  }

  public again(): SelectionRequests {
    return new SelectionRequests(this.deps, this.request, this.onChange);
  }

  public cancel(): void {
    this.translation.cancel();
    this.pump.cancelAll();
  }

  private show(): void {
    if (!this.translation.isCancelled()) this.onChange(this.translation.view());
  }

  private async chooseParagraphs(): Promise<void> {
    const { languages } = this.deps;
    const { typedIn, brief } = this.request;
    const detected = await Promise.all(
      this.translation.translatable().map(async (paragraph) => ({
        paragraph,
        language: await languages.detect(paragraph.words),
      })),
    );

    this.source =
      typedIn === undefined
        ? await languages.sourceOf(this.translation.originalText(), brief)
        : Option.some(typedIn);
    this.translation.choose(detected);
  }

  private take(free: number): Paragraph[][] {
    const size = Math.max(1, this.request.maxSegmentsPerRequest);
    const batches: Paragraph[][] = [];

    while (batches.length < free && this.queue.length > 0) batches.push(this.queue.splice(0, size));

    return batches;
  }

  private leftOut(): Paragraph[] {
    return this.translation.remaining().filter(({ id }) => this.pump.gaveUpOn(id));
  }

  private requeue(paragraphs: Paragraph[]): void {
    this.queue.push(
      ...paragraphs.filter(({ id }) => !this.translation.isSettled(id) && !this.pump.gaveUpOn(id)),
    );
  }

  private async send(
    paragraphs: Paragraph[],
    signal: AbortSignal,
  ): Promise<Result<void, ProviderError>> {
    const { target, brief } = this.request;
    const answered = await settle(
      this.deps.translator.translate(
        {
          segments: paragraphs.map(({ id, markup }) => ({ id, markup })),
          source: this.source,
          target,
          brief,
          cachePolicy: "use",
        },
        {
          signal,
          onOutcome: (outcome) => this.preview(outcome, signal),
          onDraft: (draft) => this.draft(draft, signal),
        },
      ),
    );

    if (!signal.aborted)
      for (const outcome of answered.unwrapOr([])) this.translation.settle(outcome);

    return answered.map(() => undefined);
  }

  private preview(outcome: SegmentOutcome, signal: AbortSignal): void {
    if (signal.aborted || outcome.status !== "translated") return;

    this.translation.settle(outcome);
    this.show();
  }

  private draft(draft: SegmentDraft, signal: AbortSignal): void {
    if (signal.aborted) return;

    this.translation.draft(draft);
    this.show();
  }

  private end(failure: Option<ProviderError>): void {
    this.translation.end(failure);
    this.show();
  }
}
