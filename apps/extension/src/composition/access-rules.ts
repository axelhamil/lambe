import type { SettingsReader } from "@lambe/settings/application/ports/settings-repository";
import type { AccessRules } from "../access/access-rules";

export function accessRules(settings: Pick<SettingsReader, "load">): AccessRules {
  return { current: async () => (await settings.load()).settings };
}
