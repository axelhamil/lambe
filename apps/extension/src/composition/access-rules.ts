import type { AccessRules } from "@lambe/access/application/ports/access-rules";
import type { SettingsReader } from "@lambe/settings/application/ports/settings-repository";

export function accessRules(settings: Pick<SettingsReader, "load">): AccessRules {
  return { current: async () => (await settings.load()).settings };
}
