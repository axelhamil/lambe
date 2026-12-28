import type { Result } from "@lambe/kernel/result";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { SaveSetting } from "../../settings/ports/save-setting";
import type { PageRequests } from "../services/page-requests";
import type { PageVisit } from "../sessions/page-visit";

export interface TranslatePageToDeps {
  visit: PageVisit;
  requests: PageRequests;
  save: SaveSetting;
}

export class TranslatePageToUseCase {
  public constructor(private readonly deps: TranslatePageToDeps) {}

  public async execute(code: string): Promise<Result<LanguageCode, string>> {
    const language = LanguageCode.create(code);

    if (language.isFailure) return language;

    await Promise.all([
      this.translate(language.getValue()),
      this.deps.save({ kind: "recent-target", language: code }),
    ]);

    return language;
  }

  private translate(language: LanguageCode): Promise<void> {
    const { visit, requests } = this.deps;

    return requests.withConsent(() => {
      visit.chooseTarget(language);

      return requests.translate(async (page) => {
        page.changeTarget(language);

        if (!page.isTranslated()) await page.toggle();
      });
    });
  }
}
