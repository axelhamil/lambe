export function shortcutKeys(shortcut: string): string[] {
  return shortcut.split("+").filter((key) => key !== "");
}
