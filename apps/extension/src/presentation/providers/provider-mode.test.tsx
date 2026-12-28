import { afterEach, describe, expect, test } from "bun:test";
import { renderWithSettings } from "../../composition/options/testing/render";
import { ModeChoice } from "./provider-mode";

let cleanup = async (): Promise<void> => {};

afterEach(() => cleanup());

async function shownFor(model: string, models: string[] | undefined) {
  const { container, unmount } = await renderWithSettings(
    <ModeChoice kind="ollama" model={model} models={models} onChange={() => {}} />,
  );
  cleanup = unmount;

  return {
    chosen: [...container.querySelectorAll('[role="radio"][aria-checked="true"]')].map(
      ({ id }) => id,
    ),
    commands: [...container.querySelectorAll("input[readonly]")].map((input) =>
      input.getAttribute("value"),
    ),
  };
}

describe("mode choice", () => {
  test("a_mode_whose_model_is_missing_gives_the_command_that_installs_it", async () => {
    expect(await shownFor("translategemma:4b", ["translategemma:12b"])).toEqual({
      chosen: ["provider-mode-fast"],
      commands: ["ollama pull translategemma:4b"],
    });
    expect((await shownFor("translategemma:4b", ["translategemma:4b"])).commands).toEqual([]);
    expect((await shownFor("translategemma:4b", undefined)).commands).toEqual([]);
  });

  test("another_model_leaves_both_modes_unchosen", async () => {
    expect(await shownFor("gemma3:12b", ["translategemma:12b"])).toEqual({
      chosen: [],
      commands: [],
    });
  });
});
