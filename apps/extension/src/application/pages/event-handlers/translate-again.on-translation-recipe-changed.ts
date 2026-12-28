import type { TranslationRecipeChangedEvent } from "@lambe/settings/domain/settings-in-use/events/translation-recipe-changed.event";
import type { ShownPage } from "../ports/shown-page";
import type { ModeChoice } from "../sessions/mode-choice";
import type { PageVisit } from "../sessions/page-visit";

export class TranslateAgainOnTranslationRecipeChanged {
  public constructor(
    private readonly visit: PageVisit,
    private readonly choice: ModeChoice,
    private readonly page: Pick<ShownPage, "isTranslated" | "warmUp" | "outdate">,
  ) {}

  public handle({ payload }: TranslationRecipeChangedEvent): void {
    const { model, glossary, previousGlossary } = payload;
    const isModeAsked = this.choice.settle(model);

    if (!isModeAsked && !this.visit.isWordedDifferently(previousGlossary, glossary)) return;

    if (this.page.isTranslated()) this.page.warmUp();

    this.page.outdate();
  }
}
