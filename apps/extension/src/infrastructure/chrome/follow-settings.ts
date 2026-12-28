import { followSettings as follow } from "@lambe/settings/application/queries/follow-settings";
import type { Settings } from "@lambe/settings/domain/settings";
import type { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { isOrphaned } from "./orphan-watch";

export async function followSettings(
  store: SettingsStore,
  listener: (settings: Settings) => void,
): Promise<() => void> {
  const stop = await follow(store, listener);

  return () => {
    if (!isOrphaned()) stop();
  };
}
