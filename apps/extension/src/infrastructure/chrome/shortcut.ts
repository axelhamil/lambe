export const TOGGLE_COMMAND = "toggle-translation";

export const SELECTION_COMMAND = "translate-selection";

interface Command {
  name?: string;
  shortcut?: string;
}

export interface CommandList {
  getAll(): Promise<Command[]>;
}

export async function currentShortcut(
  commands: CommandList,
  name: string = TOGGLE_COMMAND,
): Promise<string> {
  const all = await commands.getAll();

  return all.find((command) => command.name === name)?.shortcut ?? "";
}
