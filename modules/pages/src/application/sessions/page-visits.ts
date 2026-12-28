import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import { settle } from "@lambe/translation/application/dispatch/settle";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import { sourceLanguageOf } from "@lambe/translation/application/source-language";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { isSameAddress, isSameVisit } from "../../domain/visit/same-page";
import type { PageSurface } from "../ports/page-surface";

export interface PageVisit {
  readonly brief: PageBrief;
  readonly source: Promise<Option<LanguageCode>>;
}

export class PageVisits {
  private visit: PageVisit | undefined;

  public constructor(
    private readonly surface: PageSurface,
    private readonly detector: LanguageDetector,
  ) {}

  public current(): PageVisit | undefined {
    return this.visit;
  }

  public hasBegun(): boolean {
    return this.visit !== undefined;
  }

  public async read(): Promise<Result<PageVisit, ProviderError>> {
    const brief = this.surface.readBrief();
    const source = await this.sourceOf(brief);

    return source.map((language) => ({ brief, source: Promise.resolve(language) }));
  }

  public begin(visit: PageVisit): void {
    this.visit = visit;
  }

  public followNavigation(): { leftAddress: boolean } {
    const previous = this.visit;
    const brief = this.surface.readBrief();

    if (previous === undefined || isSameVisit(brief, previous.brief)) return { leftAddress: false };

    this.visit = {
      brief,
      source: this.sourceOf(brief).then((detected) => detected.unwrapOr(Option.none())),
    };

    return { leftAddress: !isSameAddress(brief, previous.brief) };
  }

  private sourceOf(brief: PageBrief): Promise<Result<Option<LanguageCode>, ProviderError>> {
    return settle(sourceLanguageOf(brief, this.detector).then((language) => Result.ok(language)));
  }
}
