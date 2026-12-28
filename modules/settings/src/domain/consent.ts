import type { Settings } from "./settings";

export function isConsented(settings: Settings): boolean {
  return settings.consentAt !== undefined;
}

export function grantConsent(settings: Settings, now: number): Settings {
  return { ...settings, consentAt: now };
}

export function withdrawConsent(settings: Settings): Settings {
  return { ...settings, consentAt: undefined };
}
