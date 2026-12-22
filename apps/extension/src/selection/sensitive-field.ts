import type { TextField } from "./focused-text";

const SENSITIVE_PURPOSE = /password|one-time-code|\bcc-/i;

const SENSITIVE_WORDS = new RegExp(
  [
    "passw|passphrase|passcode|pwd|mot.?de.?passe",
    String.raw`\b(?:pass|pin|otp|csc|ssn|mdp)\b`,
    "cvc|cvv|cryptogram|iban",
    "security.?code|code.?de.?s[ée]curit[ée]",
    String.raw`card.?(?:number|num|no)\b|num[ée]ro.?de.?(?:la.?)?carte\b`,
  ].join("|"),
  "i",
);

const CASE_CHANGE = /(?<=[a-z\d])(?=[A-Z])/g;

const NAME_SEPARATORS = /[_.[\]-]+/g;

const HIDDEN_FIELDS = "input[type=password]";

const onceHidden = new WeakSet<EventTarget>();

function labelsOf(field: TextField): string[] {
  return [...(field.labels ?? [])].map((label) =>
    label.textContent.replace(field.textContent, () => ""),
  );
}

function hintOf(field: TextField): string {
  return field instanceof HTMLInputElement ? field.placeholder : "";
}

function descriptionOf(field: TextField): string {
  const names = [field.name, field.id].map((name) =>
    name.replaceAll(CASE_CHANGE, " ").replaceAll(NAME_SEPARATORS, " "),
  );

  return [...names, field.getAttribute("aria-label") ?? "", hintOf(field), ...labelsOf(field)].join(
    "\n",
  );
}

export function rememberHiddenFields(signal: AbortSignal): void {
  const remember = (event?: Event): void => {
    const [target] = event?.composedPath() ?? [];

    if (target instanceof Element && target.matches(HIDDEN_FIELDS)) onceHidden.add(target);

    for (const field of document.querySelectorAll(HIDDEN_FIELDS)) onceHidden.add(field);
  };

  remember();
  window.addEventListener("focusin", remember, { capture: true, signal });
  window.addEventListener("pointerdown", remember, { capture: true, passive: true, signal });
}

export function isSensitive(field: TextField): boolean {
  if (field.type === "password" || onceHidden.has(field)) return true;

  if (SENSITIVE_PURPOSE.test(field.getAttribute("autocomplete") ?? "")) return true;

  return SENSITIVE_WORDS.test(descriptionOf(field));
}
