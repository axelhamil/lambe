const SENSITIVE_PURPOSE = /password|one-time-code|\bcc-/i;

const SENSITIVE_NAME =
  /passw|mot.?de.?passe|pwd|passphrase|\bpin\b|\botp\b|cvc|cvv|card.?(?:number|num|no)\b|iban|\bssn\b/i;

export function isSensitive(field: HTMLInputElement | HTMLTextAreaElement): boolean {
  if (field.type === "password") return true;

  if (SENSITIVE_PURPOSE.test(field.getAttribute("autocomplete") ?? "")) return true;

  return SENSITIVE_NAME.test(`${field.name} ${field.id} ${field.getAttribute("aria-label") ?? ""}`);
}
