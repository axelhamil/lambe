import type { Result } from "@lambe/kernel/result";
import type { Settings } from "@lambe/settings/domain/settings";
import type { SettingsProblem } from "@lambe/settings/infrastructure/chrome/settings-store";
import { renderError } from "../../i18n/render-error";

export type Saved = Result<void, SettingsProblem>;

export interface SettingsAccess {
  settings: Settings;
  update(change: (current: Settings) => Settings): Promise<Saved>;
}

export function problemNotice(problem: SettingsProblem): string {
  return renderError({ code: problem.code });
}
