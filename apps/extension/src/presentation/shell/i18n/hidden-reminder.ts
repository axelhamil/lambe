import type { UiText } from "./ui-text";

export function hiddenReminder(shortcut: string, text: UiText): string {
  return shortcut === ""
    ? text.translate("note.hiddenWithoutShortcut")
    : text.translate("note.hidden", shortcut);
}
