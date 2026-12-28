import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { fakeUiText } from "../i18n/testing/fake-ui-text";
import { CommandLine } from "./command-line";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let cleanup = async (): Promise<void> => {};

afterEach(() => cleanup());

async function copiedWhen(allowed: boolean) {
  const clipboard = spyOn(navigator.clipboard, "writeText").mockImplementation(async () => {
    if (!allowed) throw new Error("Refused.");
  });
  const fallback = document.execCommand;
  const container = document.createElement("div");
  const root = createRoot(container);

  Object.assign(document, { execCommand: () => allowed });
  document.body.replaceChildren(container);
  cleanup = async () => {
    clipboard.mockRestore();
    Object.assign(document, { execCommand: fallback });
    await act(async () => root.unmount());
  };

  await act(async () => root.render(<CommandLine command="ollama serve" text={fakeUiText} />));
  await act(async () => container.querySelector("button")?.click());

  const field = container.querySelector("input");

  return {
    sent: clipboard.mock.calls.flat(),
    button: container.querySelector("button")?.getAttribute("aria-label"),
    alert: container.querySelector('[role="alert"]')?.textContent,
    selected: field?.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0),
  };
}

describe("command line", () => {
  test("a_copied_command_says_so", async () => {
    expect(await copiedWhen(true)).toMatchObject({
      sent: ["ollama serve"],
      button: "<card.copied>",
      alert: undefined,
    });
  });

  test("a_refused_copy_says_so_and_selects_the_command", async () => {
    expect(await copiedWhen(false)).toMatchObject({
      button: "<common.copy>",
      alert: "<card.copyFailed>",
      selected: "ollama serve",
    });
  });
});
