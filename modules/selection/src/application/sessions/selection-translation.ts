import { Option } from "@lambe/kernel/option";
import type { Result } from "@lambe/kernel/result";
import type { Pause } from "@lambe/translation/application/dispatch/pause";
import {
  RequestPump,
  type RequestScope,
} from "@lambe/translation/application/dispatch/request-pump";
import { settle } from "@lambe/translation/application/dispatch/settle";
import type { BatchTranslator } from "@lambe/translation/application/ports/batch-translator";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import type { ProviderCapacity } from "@lambe/translation/application/ports/provider-capacity";
import { sourceLanguageOf } from "@lambe/translation/application/source-language";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import type { SegmentDraft, SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import {
  isTooShortToDetect,
  shouldSkipBlock,
} from "@lambe/translation/domain/language/skip-policy";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { toMarkup } from "@lambe/translation/domain/text/markup";
import { hasNothingToTranslate } from "@lambe/translation/domain/text/nothing-to-translate";
import { LINE_BREAKS, restoreKept, typedLinesOf } from "../../domain/text/typed-lines";

export type SelectionView =
  | { kind: "translating"; text: string }
  | { kind: "translated"; text: string; untranslated: number }
  | { kind: "nothing-to-translate" }
  | { kind: "error"; error: ProviderError };

export interface SelectionTranslationDeps {
  translator: BatchTranslator;
  capacity: ProviderCapacity;
  detector: LanguageDetector;
  brief: PageBrief;
  target: LanguageCode;
  typedIn?: LanguageCode;
  maxConcurrency: number;
  maxSegmentsPerRequest: number;
  pause?: Pause;
}

interface Paragraph {
  id: string;
  text: string;
  before: string;
  words: string;
  markup: string;
  kept: string[];
}

function linesOf(text: string): Omit<Paragraph, "id">[] {
  const parts = text.split(LINE_BREAKS);

  return parts.flatMap((part, index) =>
    index % 2 === 0
      ? [
          {
            text: part,
            before: parts[index - 1] ?? "",
            words: part,
            markup: toMarkup([{ kind: "text", text: part }]),
            kept: [],
          },
        ]
      : [],
  );
}

function numbered(lines: Omit<Paragraph, "id">[]): Paragraph[] {
  let next = 0;

  return lines.map((line) => ({ ...line, id: line.words === "" ? "" : `${next++}` }));
}

function untranslatable(): ProviderError {
  return providerError("PROVIDER_BAD_RESPONSE", "The model could not translate the selection.");
}

export class SelectionTranslation {
  private readonly paragraphs: Paragraph[];
  private readonly wanted = new Map<string, Paragraph>();
  private readonly written = new Map<string, string>();
  private readonly drafts = new Map<string, string>();
  private readonly refused = new Set<string>();
  private readonly pump: RequestPump<Paragraph>;
  private queue: Paragraph[] = [];
  private source: Option<LanguageCode> = Option.none();
  private cancelled = false;

  public constructor(
    private readonly deps: SelectionTranslationDeps,
    text: string,
    private readonly onChange: (view: SelectionView) => void,
  ) {
    this.paragraphs = numbered(deps.typedIn === undefined ? linesOf(text) : typedLinesOf(text));
    this.pump = new RequestPump<Paragraph>(
      {
        canPump: () => !this.cancelled,
        take: (free) => this.take(free),
        run: (paragraphs, scope) => this.request(paragraphs, scope),
        leftOut: () => this.setAside(),
        requeue: (paragraphs) => this.requeue(paragraphs),
        keyOf: ({ id }) => id,
        drained: (failure) => this.finish(failure),
      },
      { capacity: deps.capacity, maxConcurrency: deps.maxConcurrency, pause: deps.pause },
    );
  }

  public async start(): Promise<void> {
    this.reset();
    this.report({ kind: "translating", text: "" });
    await this.choose();

    if (this.cancelled) return;

    if (this.wanted.size === 0) return this.report({ kind: "nothing-to-translate" });

    this.queue = [...this.wanted.values()];
    this.pump.schedule();
    await this.pump.whenIdle();
  }

  public cancel(): void {
    this.cancelled = true;
    this.pump.cancelAll();
  }

  private reset(): void {
    this.pump.cancelAll();
    this.cancelled = false;
    this.wanted.clear();
    this.written.clear();
    this.drafts.clear();
    this.refused.clear();
  }

  private report(view: SelectionView): void {
    if (!this.cancelled) this.onChange(view);
  }

  private async choose(): Promise<void> {
    const text = this.paragraphs.map((paragraph) => paragraph.text).join("\n");
    const foreign = await Promise.all(
      this.paragraphs.map((paragraph) => this.isForeign(paragraph)),
    );

    this.source = await this.sourceOf(text);
    this.paragraphs.forEach((paragraph, index) => {
      if (foreign[index]) this.wanted.set(paragraph.id, paragraph);
    });
  }

  private async isForeign({ words }: Paragraph): Promise<boolean> {
    if (hasNothingToTranslate([words], this.deps.target)) return false;

    return !shouldSkipBlock({
      declared: Option.fromNullable(this.deps.typedIn),
      detected: await this.detect(words),
      target: this.deps.target,
      charCount: words.length,
    });
  }

  private async sourceOf(text: string): Promise<Option<LanguageCode>> {
    if (this.deps.typedIn !== undefined) return Option.some(this.deps.typedIn);

    const page = await sourceLanguageOf(this.deps.brief, this.deps.detector).catch(() =>
      Option.none<LanguageCode>(),
    );
    const own = await this.detect(text);
    const alike = own.flatMap((code) =>
      page.filter((declared) => declared.sharesPrimarySubtagWith(code)),
    );

    return own.isNone() || alike.isSome() ? page : own;
  }

  private async detect(text: string): Promise<Option<LanguageCode>> {
    if (isTooShortToDetect(text.length)) return Option.none();

    return this.deps.detector.detect(text).catch(() => Option.none());
  }

  private take(free: number): Paragraph[][] {
    const size = Math.max(1, this.deps.maxSegmentsPerRequest);
    const batches: Paragraph[][] = [];

    while (batches.length < free && this.queue.length > 0) batches.push(this.queue.splice(0, size));

    return batches;
  }

  private requeue(paragraphs: Paragraph[]): void {
    this.queue.push(
      ...paragraphs.filter(({ id }) => !this.isSettled(id) && !this.pump.gaveUpOn(id)),
    );
  }

  private isSettled(id: string): boolean {
    return this.written.has(id) || this.refused.has(id);
  }

  private setAside(): Paragraph[] {
    return [...this.wanted.values()].filter(
      ({ id }) => !this.isSettled(id) && this.pump.gaveUpOn(id),
    );
  }

  private async request(
    paragraphs: Paragraph[],
    { signal }: RequestScope,
  ): Promise<Result<void, ProviderError>> {
    const answered = await settle(
      this.deps.translator.translate(
        {
          segments: paragraphs.map(({ id, markup }) => ({ id, markup })),
          source: this.source,
          target: this.deps.target,
          brief: this.deps.brief,
          cachePolicy: "use",
        },
        {
          signal,
          onOutcome: (outcome) => this.preview(outcome, signal),
          onDraft: (draft) => this.draft(draft, signal),
        },
      ),
    );

    if (!signal.aborted) for (const outcome of answered.unwrapOr([])) this.keep(outcome);

    return answered.map(() => undefined);
  }

  private keep(outcome: SegmentOutcome): void {
    const text =
      outcome.status === "translated"
        ? this.restored(outcome.id, outcome.markup)
        : Option.none<string>();

    this.drafts.delete(outcome.id);

    if (text.isNone()) this.refused.add(outcome.id);
    else this.written.set(outcome.id, text.unwrap().trim());
  }

  private restored(id: string, markup: string): Option<string> {
    return restoreKept(markup, this.wanted.get(id)?.kept ?? []);
  }

  private preview(outcome: SegmentOutcome, signal: AbortSignal): void {
    if (signal.aborted || outcome.status !== "translated") return;

    this.keep(outcome);
    this.reportWriting();
  }

  private draft(draft: SegmentDraft, signal: AbortSignal): void {
    if (signal.aborted) return;

    if (draft.status === "withdrawn") this.drafts.delete(draft.id);
    else
      this.restored(draft.id, draft.markup).map((text) => this.drafts.set(draft.id, text.trim()));

    this.reportWriting();
  }

  private reportWriting(): void {
    this.report({
      kind: "translating",
      text: this.compose(({ id }) => this.written.get(id) ?? this.drafts.get(id)).trim(),
    });
  }

  private finish(failure: Option<ProviderError>): void {
    const error =
      failure.isSome() || this.written.size > 0 ? failure : Option.some(untranslatable());

    this.report(
      error
        .map((cause): SelectionView => ({ kind: "error", error: cause }))
        .unwrapOr(this.translated()),
    );
  }

  private translated(): SelectionView {
    return {
      kind: "translated",
      text: this.compose(({ id, text }) => this.written.get(id) ?? text),
      untranslated: this.wanted.size - this.written.size,
    };
  }

  private compose(textOf: (paragraph: Paragraph) => string | undefined): string {
    return this.paragraphs
      .flatMap((paragraph) => {
        const text = textOf(paragraph);

        return text === undefined ? [] : [`${paragraph.before}${text}`];
      })
      .join("");
  }
}
