import type { Settings } from "../settings/settings";
import type { SettingsStore } from "../settings/settings-store";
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
