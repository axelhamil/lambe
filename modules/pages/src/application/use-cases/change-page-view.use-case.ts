import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { PageSurface } from "../ports/page-surface";

export interface ChangePageViewInput {
  bilingual: boolean;
}

export class ChangePageViewUseCase {
  public constructor(
    private readonly page: PageTranslation,
    private readonly surface: PageSurface,
  ) {}

  public execute({ bilingual }: ChangePageViewInput): void {
    if (this.page.changeView(bilingual)) this.surface.pair(this.page.pairedLanguage());
  }
}
