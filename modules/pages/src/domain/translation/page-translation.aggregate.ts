import { Aggregate } from "@lambe/kernel/aggregate";
import { Option } from "@lambe/kernel/option";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import {
  isShowingTranslation,
  isTranslatedWith,
  type TranslationProgress,
  type ViewState,
} from "@lambe/translation/domain/state/view-state";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { AwaitedPassagesChangedEvent } from "./events/awaited-passages-changed.event";
import { OriginalPageShownEvent } from "./events/original-page-shown.event";
import { PageTranslatedEvent } from "./events/page-translated.event";
import { PageTranslationFailedEvent } from "./events/page-translation-failed.event";
import { PageTranslationStartedEvent } from "./events/page-translation-started.event";
import { TargetLanguageChangedEvent } from "./events/target-language-changed.event";
import { type PageStanding, translatingView, viewAt } from "./page-standing";
import type { SurfaceView } from "./surface-view";

function untranslatable(): ProviderError {
  return providerError("PROVIDER_BAD_RESPONSE", "The model could not translate this passage.");
}

export class PageTranslation extends Aggregate {
  private readonly awaited = new Map<string, BlockId>();
  private readonly passageViews = new Map<string, SurfaceView>();
  private current: ViewState = { kind: "original" };
  private wanted: SurfaceView = "original";
  private menusAsked = false;
  private bilingual = false;
  private toldWaiting = "";

  public constructor(private target: LanguageCode) {
    super();
  }

  public state(): ViewState {
    return this.current;
  }

  public targetLanguage(): LanguageCode {
    return this.target;
  }

  public hasMenusAsked(): boolean {
    return this.menusAsked;
  }

  public pairedLanguage(): Option<LanguageCode> {
    return this.bilingual ? Option.some(this.target) : Option.none();
  }

  public wantsTranslation(): boolean {
    return this.wanted === "translated";
  }

  public isShowingTranslation(): boolean {
    return isShowingTranslation(this.current);
  }

  public hasFailed(): boolean {
    return this.current.kind === "error";
  }

  public expectsReplies(): boolean {
    if (this.isShowingTranslation()) return true;

    return this.current.kind === "original" && this.awaited.size > 0;
  }

  public start(): void {
    this.want("translated");
    this.current = { kind: "translating" };
    this.addEvent(new PageTranslationStartedEvent());
  }

  public resume(standing: PageStanding): void {
    if (!this.wantsTranslation()) this.want("translated");

    this.current = viewAt(standing);
    this.addEvent(
      standing.isComplete ? new PageTranslatedEvent() : new PageTranslationStartedEvent(),
    );
  }

  public advance(progress: TranslationProgress): boolean {
    if (this.current.kind !== "translating") return false;

    this.current = translatingView(progress);

    return true;
  }

  public complete(standing: PageStanding): void {
    if (!standing.isComplete || !this.isShowingTranslation()) return;

    if (isTranslatedWith(standing.untranslated, this.current)) return;

    this.current = viewAt(standing);
    this.addEvent(new PageTranslatedEvent());
  }

  public fail(error: ProviderError): void {
    this.tellWaiting([]);
    this.current = { kind: "error", error };
    this.addEvent(new PageTranslationFailedEvent());
  }

  public showOriginal(): void {
    this.want("original");
    this.returnToOriginal();
  }

  public leaveFailedPassages(): void {
    if (this.hasFailed() && !this.wantsTranslation()) this.returnToOriginal();
  }

  public changeTarget(target: LanguageCode): boolean {
    if (target.value === this.target.value) return false;

    this.target = target;
    this.addEvent(new TargetLanguageChangedEvent());

    return true;
  }

  public changeView(bilingual: boolean): boolean {
    if (bilingual === this.bilingual) return false;

    this.bilingual = bilingual;

    return true;
  }

  public askMenus(): void {
    this.menusAsked = true;
  }

  public leaveAddress(): void {
    this.menusAsked = false;
  }

  public waitingPassages(): BlockId[] {
    return [...this.awaited.values()];
  }

  public awaitsPassage(key: string): boolean {
    return this.awaited.has(key);
  }

  public askPassage(id: BlockId): void {
    this.leaveFailedPassages();

    if (!this.wantsTranslation()) this.passageViews.set(id.value, "translated");

    this.awaited.set(id.value, id);
    this.tellWaiting();
  }

  public flipPassage(id: BlockId): SurfaceView {
    const shown = this.passageViews.get(id.value) ?? this.wanted;
    const view = shown === "translated" ? "original" : "translated";

    this.passageViews.set(id.value, view);

    return view;
  }

  public confirmOriginal(): void {
    const isTranslationLeft =
      this.awaited.size > 0 || [...this.passageViews.values()].includes("translated");

    if (this.current.kind === "original" && !isTranslationLeft) this.returnToOriginal();
  }

  public answerPassage(key: string): void {
    if (this.awaited.delete(key)) this.tellWaiting();
  }

  public missPassages(missed: BlockId[]): void {
    if (missed.length > 0 && !this.wantsTranslation()) {
      this.fail(untranslatable());

      return;
    }

    for (const { value } of missed) this.answerPassage(value);
  }

  public forgetPassage(key: string): void {
    this.passageViews.delete(key);
    this.answerPassage(key);
  }

  public forgetPassages(): void {
    this.awaited.clear();
    this.passageViews.clear();
    this.tellWaiting();
  }

  private want(view: SurfaceView): void {
    this.forgetPassages();
    this.wanted = view;
  }

  private returnToOriginal(): void {
    this.current = { kind: "original" };
    this.addEvent(new OriginalPageShownEvent());
  }

  private tellWaiting(waiting = this.waitingPassages()): void {
    const keys = waiting.map(({ value }) => value).join(" ");

    if (keys === this.toldWaiting) return;

    this.toldWaiting = keys;
    this.addEvent(new AwaitedPassagesChangedEvent({ waiting }));
  }
}
