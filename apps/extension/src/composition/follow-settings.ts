import type { Settings } from "@lambe/settings/domain/settings";
import type { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { isOrphaned } from "./orphan-watch";

export async function followSettings(
  store: SettingsStore,
  listener: (settings: Settings) => void,
): Promise<() => void> {
  const stop = store.subscribe(({ settings }) => listener(settings));
  const { settings } = await store.load();

  listener(settings);

  return () => {
    if (!isOrphaned()) stop();
  };
}
