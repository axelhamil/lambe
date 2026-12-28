import { Option } from "@lambe/kernel/option";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import type { SegmentDraft, SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import { shouldSkipBlock } from "@lambe/translation/domain/language/skip-policy";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { hasNothingToTranslate } from "@lambe/translation/domain/text/nothing-to-translate";
import { numbered, type Paragraph, selectedLinesOf } from "../text/paragraphs";
import { restoreKept, typedLinesOf } from "../text/typed-lines";
import type { SelectionView } from "./selection-view";

export interface ChosenSelection {
  text: string;
  target: LanguageCode;
  typedIn?: LanguageCode;
}

export interface DetectedParagraph {
  paragraph: Paragraph;
  language: Option<LanguageCode>;
}

function untranslatable(): ProviderError {
  return providerError("PROVIDER_BAD_RESPONSE", "The model could not translate the selection.");
}

export class SelectionTranslation {
  private readonly wanted = new Map<string, Paragraph>();
  private readonly written = new Map<string, string>();
  private readonly drafts = new Map<string, string>();
  private readonly refused = new Set<string>();
  private ending: Option<SelectionView> = Option.none();
  private cancelled = false;

  private constructor(
    private readonly paragraphs: Paragraph[],
    private readonly target: LanguageCode,
    private readonly typedIn: Option<LanguageCode>,
  ) {}

  public static create({ text, target, typedIn }: ChosenSelection): SelectionTranslation {
    const lines = typedIn === undefined ? selectedLinesOf(text) : typedLinesOf(text);

    return new SelectionTranslation(numbered(lines), target, Option.fromNullable(typedIn));
  }

  public cancel(): void {
    this.cancelled = true;
  }

  public choose(detected: DetectedParagraph[]): void {
    for (const { paragraph, language } of detected)
      if (this.isForeign(paragraph, language)) this.wanted.set(paragraph.id, paragraph);

    if (this.wanted.size === 0) this.ending = Option.some({ kind: "nothing-to-translate" });
  }

  public draft(draft: SegmentDraft): void {
    if (draft.status === "withdrawn") {
      this.drafts.delete(draft.id);

      return;
    }

    const text = this.restored(draft.id, draft.markup);

    if (text.isSome()) this.drafts.set(draft.id, text.unwrap());
  }

  public settle(outcome: SegmentOutcome): void {
    const text =
      outcome.status === "translated"
        ? this.restored(outcome.id, outcome.markup)
        : Option.none<string>();

    this.drafts.delete(outcome.id);

    if (text.isSome()) this.written.set(outcome.id, text.unwrap());
    else this.refused.add(outcome.id);
  }

  public end(failure: Option<ProviderError>): void {
    const error =
      failure.isSome() || this.written.size > 0 ? failure : Option.some(untranslatable());

    this.ending = Option.some(
      error
        .map((cause): SelectionView => ({ kind: "error", error: cause }))
        .unwrapOr(this.translated()),
    );
  }

  public isCancelled(): boolean {
    return this.cancelled;
  }

  public isOver(): boolean {
    return this.cancelled || this.ending.isSome();
  }

  public originalText(): string {
    return this.paragraphs.map(({ text }) => text).join("\n");
  }

  public translatable(): Paragraph[] {
    return this.paragraphs.filter(({ words }) => !hasNothingToTranslate([words], this.target));
  }

  public remaining(): Paragraph[] {
    return [...this.wanted.values()].filter(({ id }) => !this.isSettled(id));
  }

  public isSettled(id: string): boolean {
    return this.written.has(id) || this.refused.has(id);
  }

  public view(): SelectionView {
    if (this.ending.isSome()) return this.ending.unwrap();

    const text = this.compose(({ id }) => this.written.get(id) ?? this.drafts.get(id));

    return { kind: "translating", text: text.trim() };
  }

  private isForeign({ words }: Paragraph, detected: Option<LanguageCode>): boolean {
    return !shouldSkipBlock({
      declared: this.typedIn,
      detected,
      target: this.target,
      charCount: words.length,
    });
  }

  private restored(id: string, markup: string): Option<string> {
    return restoreKept(markup, this.wanted.get(id)?.kept ?? []).map((text) => text.trim());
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
