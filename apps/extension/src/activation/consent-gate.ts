import type { AccessRules } from "../access/access-rules";

export async function hasConsent(rules: AccessRules): Promise<boolean> {
  const { consentAt } = await rules.current();

  return consentAt !== undefined;
}

export async function runWithConsent(
  rules: AccessRules,
  action: () => void,
  openSettings: () => void,
): Promise<void> {
  if (await hasConsent(rules)) {
    action();

    return;
  }

  openSettings();
}
