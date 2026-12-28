import { isConsented } from "../settings/consent";
import type { SettingsStore } from "../settings/settings-store";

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
