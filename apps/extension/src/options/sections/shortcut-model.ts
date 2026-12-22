import { type CommandList, currentShortcut, SELECTION_COMMAND } from "../../activation/shortcut";

const SHORTCUTS_PAGE = "chrome://extensions/shortcuts";

interface ShortcutModelDeps {
  commands: CommandList;
  tabs: { create(properties: { url: string }): Promise<unknown> };
}

export function shortcutKeys(shortcut: string): string[] {
  return shortcut.split("+").filter((key) => key !== "");
}

export function shortcutModel({ commands, tabs }: ShortcutModelDeps) {
  return {
    current: (): Promise<string> => currentShortcut(commands),
    selection: (): Promise<string> => currentShortcut(commands, SELECTION_COMMAND),
    openShortcutSettings: async (): Promise<void> => {
      await tabs.create({ url: SHORTCUTS_PAGE });
    },
  };
}
