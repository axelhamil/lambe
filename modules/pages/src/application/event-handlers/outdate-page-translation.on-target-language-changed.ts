import type { OutdatePageTranslationUseCase } from "../use-cases/outdate-page-translation.use-case";

export class OutdatePageTranslationOnTargetLanguageChanged {
  public constructor(private readonly outdatePage: OutdatePageTranslationUseCase) {}

  public handle(): void {
    this.outdatePage.execute();
  }
}
