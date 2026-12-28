import type { AccessRules } from "@lambe/access/application/ports/access-rules";
import type {
  SettingsReader,
  SettingsRepository,
} from "@lambe/settings/application/ports/settings-repository";
import { ChangeSettingsUseCase } from "@lambe/settings/application/use-cases/change-settings.use-case";

export function currentRules(settings: SettingsReader): Pick<AccessRules, "current"> {
  return { current: async () => (await settings.load()).settings };
}

export function accessRules(settings: SettingsRepository): AccessRules {
  const changeSettings = new ChangeSettingsUseCase(settings);

  return { ...currentRules(settings), change: (change) => changeSettings.execute(change) };
}
