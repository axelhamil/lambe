import type { Settings } from "../../domain/settings";
import type { SettingsReader } from "../ports/settings-repository";

export async function followSettings(
  reader: SettingsReader,
  listener: (settings: Settings) => void,
): Promise<() => void> {
  const stop = reader.subscribe(({ settings }) => listener(settings));
  const { settings } = await reader.load();

  listener(settings);

  return stop;
}
