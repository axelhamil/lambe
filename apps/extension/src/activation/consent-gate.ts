import { isConsented } from "@lambe/settings/domain/consent";
import type { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";

export async function hasConsent(settings: SettingsStore): Promise<boolean> {
  const { settings: current } = await settings.load();

  return isConsented(current);
}

export async function runWithConsent(
  settings: SettingsStore,
  action: () => void,
  openSettings: () => void,
): Promise<void> {
  if (await hasConsent(settings)) {
    action();

    return;
  }

  openSettings();
}
