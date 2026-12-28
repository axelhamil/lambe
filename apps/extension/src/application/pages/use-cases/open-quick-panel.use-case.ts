import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import { pageLanguageOf } from "../page-language";
import type { ShownPage } from "../ports/shown-page";
import type { ModeChoice } from "../sessions/mode-choice";
import type { PageVisit } from "../sessions/page-visit";

export interface OpenQuickPanelDeps {
  visit: PageVisit;
  choice: ModeChoice;
  page: Pick<ShownPage, "brief">;
  detector: LanguageDetector;
  refresh(): void;
}

export class OpenQuickPanelUseCase {
  public constructor(private readonly deps: OpenQuickPanelDeps) {}

  public async execute(): Promise<void> {
    const { visit, choice, page, detector, refresh } = this.deps;

    choice.forgetMissing();
    visit.readLanguage(await pageLanguageOf(page.brief(), detector));
    refresh();
  }
}
