import { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { PageRules } from "../page-rules";

export class PageVisit {
  private isTouched = false;
  private isAsked = false;
  private isHiding = false;
  private chosenTarget: Option<LanguageCode> = Option.none();
  private latest: Option<PageRules> = Option.none();
  private language: Option<LanguageCode> = Option.none();

  public touched(): boolean {
    return this.isTouched;
  }

  public asked(): boolean {
    return this.isAsked;
  }

  public rules(): Option<PageRules> {
    return this.latest;
  }

  public pageLanguage(): Option<LanguageCode> {
    return this.language;
  }

  public targetOr(target: LanguageCode): LanguageCode {
    return this.chosenTarget.unwrapOr(target);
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

  public follow(rules: PageRules): { glossaryChanged: boolean; dotJustHidden: boolean } {
    const target = this.targetOr(rules.target);
    const glossaryChanged = this.latest
      .filter((previous) => previous.glossaryIdIn(target) !== rules.glossaryIdIn(target))
      .isSome();
    const dotJustHidden = this.isHiding && rules.hideBubble;

    this.latest = Option.some(rules);

    if (dotJustHidden) this.isHiding = false;

    return { glossaryChanged, dotJustHidden };
  }
}
