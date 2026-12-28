import { Option } from "@lambe/kernel/option";
import type { GlossaryEntry } from "@lambe/settings/domain/glossary/glossary";
import type { SettingsInUse } from "@lambe/settings/domain/settings-in-use/settings-in-use.aggregate";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { type PageRules, pageRulesFor, wordingOn } from "../page-rules";

export class PageVisit {
  private isTouched = false;
  private isAsked = false;
  private isHiding = false;
  private chosenTarget: Option<LanguageCode> = Option.none();
  private language: Option<LanguageCode> = Option.none();

  public constructor(
    private readonly origin: string,
    private readonly settings: SettingsInUse,
  ) {}

  public touched(): boolean {
    return this.isTouched;
  }

  public asked(): boolean {
    return this.isAsked;
  }

  public rules(): Option<PageRules> {
    return this.settings.current().map((settings) => pageRulesFor(settings, this.origin));
  }

  public pageLanguage(): Option<LanguageCode> {
    return this.language;
  }

  public targetOr(target: LanguageCode): LanguageCode {
    return this.chosenTarget.unwrapOr(target);
  }

  public target(): LanguageCode {
    return this.targetOr(this.rules().unwrap().target);
  }

  public isWordedDifferently(before: GlossaryEntry[], after: GlossaryEntry[]): boolean {
    const target = this.target();

    return wordingOn(this.origin, before, target) !== wordingOn(this.origin, after, target);
  }

  public touch(): void {
    this.isTouched = true;
  }

  public ask(): void {
    this.isAsked = true;
  }

  public hideDot(): void {
    this.isHiding = true;
  }

  public chooseTarget(target: LanguageCode): void {
    this.chosenTarget = Option.some(target);
  }

  public readLanguage(language: Option<LanguageCode>): void {
    this.language = language;
  }

  public finishesHidingDot(): boolean {
    const isHidden = this.isHiding && this.rules().unwrap().hideBubble;

    if (isHidden) this.isHiding = false;

    return isHidden;
  }
}
