export const TOGGLE_COMMAND = "toggle-translation";

interface Command {
  name?: string;
  shortcut?: string;
}

export interface CommandList {
  getAll(): Promise<Command[]>;
}

export async function currentShortcut(commands: CommandList): Promise<string> {
  const all = await commands.getAll();

  return all.find((command) => command.name === TOGGLE_COMMAND)?.shortcut ?? "";
}
