import { type SettingsChange, withChange } from "../../domain/settings-change";
import type { SavedSettings, SettingsRepository } from "../ports/settings-repository";

export class ChangeSettingsUseCase {
  public constructor(private readonly settings: Pick<SettingsRepository, "update">) {}

  public execute(change: SettingsChange): Promise<SavedSettings> {
    return this.settings.update((current) => withChange(current, change));
  }
}
