import type { Settings } from "./settings";

export function isConsented(settings: Settings): boolean {
  return settings.consentAt !== undefined;
}
