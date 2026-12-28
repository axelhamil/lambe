import type { SavedServer } from "@lambe/providers/application/ports/saved-server";
import type { SettingsRepository } from "@lambe/settings/application/ports/settings-repository";
import { ChangeSettingsUseCase } from "@lambe/settings/application/use-cases/change-settings.use-case";

export function savedServer(settings: SettingsRepository): SavedServer {
  const changeSettings = new ChangeSettingsUseCase(settings);

  return {
    current: async () => (await settings.load()).settings.provider,
    save: (provider) => changeSettings.execute({ kind: "provider", provider }),
  };
}
