import type { StoredTranslations } from "../ports/stored-translations";

export class ClearTranslationCacheUseCase {
  public constructor(private readonly translations: StoredTranslations) {}

  public execute(): Promise<void> {
    return this.translations.clear();
  }
}
