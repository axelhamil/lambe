import { describe, expect, test } from "bun:test";
import { currentShortcut } from "./shortcut";

const commandsWith = (shortcut: string | undefined) => ({
  getAll: async () => [
    { name: "_execute_action", shortcut: "Ctrl+Shift+Y" },
    { name: "translate-selection", shortcut: "Alt+Shift+L" },
    { name: "toggle-translation", ...(shortcut === undefined ? {} : { shortcut }) },
  ],
});

describe("shortcut settings", () => {
  test("reads_the_binding_of_the_toggle_command", async () => {
    expect(await currentShortcut(commandsWith("Alt+L"))).toBe("Alt+L");
  });

  test("unset_binding_reads_as_empty", async () => {
    expect(await currentShortcut(commandsWith(""))).toBe("");
    expect(await currentShortcut(commandsWith(undefined))).toBe("");
  });
});
