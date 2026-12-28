import type {
  SavedSettings,
  SettingsProblem,
} from "@lambe/settings/application/ports/settings-repository";
import type { Settings } from "@lambe/settings/domain/settings";
import { renderError } from "../../i18n/render-error";

export type Saved = SavedSettings;

export interface SettingsAccess {
  settings: Settings;
  update(change: (current: Settings) => Settings): Promise<Saved>;
}

export function problemNotice(problem: SettingsProblem): string {
  return renderError({ code: problem.code });
}
