import { defaultSettings } from "../../domain/settings";
import type { SavedSettings, SettingsRepository } from "../ports/settings-repository";

export class ResetSettingsUseCase {
  public constructor(
    private readonly settings: Pick<SettingsRepository, "save">,
    private readonly uiLanguage: string,
  ) {}

  public execute(): Promise<SavedSettings> {
    return this.settings.save(defaultSettings(this.uiLanguage));
  }
}
