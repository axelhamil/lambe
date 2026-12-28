import type { Option } from "@lambe/kernel/option";
import type { Result } from "@lambe/kernel/result";
import type { Settings } from "../../domain/settings";

export interface SettingsProblem {
  code: "SETTINGS_INVALID" | "SETTINGS_FROM_NEWER_VERSION";
  issues: string[];
}

export interface LoadedSettings {
  settings: Settings;
  problem: Option<SettingsProblem>;
}

export type SavedSettings = Result<Settings, SettingsProblem>;

export interface SettingsReader {
  load(): Promise<LoadedSettings>;
  subscribe(listener: (loaded: LoadedSettings) => void): () => void;
}

export interface SettingsRepository extends SettingsReader {
  save(next: Settings): Promise<SavedSettings>;
  update(change: (current: Settings) => Settings): Promise<SavedSettings>;
}
