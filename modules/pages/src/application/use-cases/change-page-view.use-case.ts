import type { LanguageTriage } from "../sessions/language-triage";
import type { PassageReading } from "../sessions/passage-reading";

export interface ChangePageViewInput {
  bilingual: boolean;
}

export class ChangePageViewUseCase {
  public constructor(
    private readonly reading: PassageReading,
    private readonly triage: LanguageTriage,
  ) {}

  public execute({ bilingual }: ChangePageViewInput): void {
    if (bilingual === this.reading.isPaired()) return;

    this.reading.pair(bilingual, this.triage.targetLanguage());
  }
}
