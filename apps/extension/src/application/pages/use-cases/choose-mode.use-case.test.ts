import { describe, expect, mock, test } from "bun:test";
import { createModeSwitch } from "./choose-mode.use-case";

function setup(models: string[] | undefined) {
  const save = mock(async (_model: string) => true);
  const modes = createModeSwitch({
    installedModels: async () => models,
    currentModel: () => "translategemma:12b",
    save,
    changed: () => {},
  });

  return { modes, save };
}

describe("mode switch", () => {
  test("a_mode_whose_model_is_missing_changes_nothing_and_says_so", async () => {
    const { modes, save } = setup(["translategemma:12b"]);

    await modes.choose("fast");

    expect(save).not.toHaveBeenCalled();
    expect(modes.view().missing.toUndefined()).toBe("fast");
    expect(modes.view().asked.isNone()).toBe(true);
  });

  test("an_unknown_list_does_not_block_the_change", async () => {
    const { modes, save } = setup(undefined);

    await modes.choose("fast");

    expect(save.mock.calls).toEqual([["translategemma:4b"]]);
  });

  test("only_the_page_that_asked_takes_the_new_model_as_its_own_change", async () => {
    const { modes } = setup(["translategemma:4b"]);
    const elsewhere = modes.settle("translategemma:4b");

    await modes.choose("fast");

    expect([
      elsewhere,
      modes.settle("translategemma:4b"),
      modes.settle("translategemma:4b"),
    ]).toEqual([false, true, false]);
  });

  test("the_last_choice_wins_over_a_slower_answer", async () => {
    const answers: ((models: string[]) => void)[] = [];
    const save = mock(async (_model: string) => true);
    const modes = createModeSwitch({
      installedModels: () => new Promise((resolve) => answers.push(resolve)),
      currentModel: () => "translategemma:12b",
      save,
      changed: () => {},
    });
    const both = [modes.choose("fast"), modes.choose("quality")];

    for (const answer of answers) answer(["translategemma:4b", "translategemma:12b"]);

    await Promise.all(both);

    expect(save.mock.calls).toEqual([["translategemma:12b"]]);
    expect(modes.view().asked.isNone()).toBe(true);
    expect(modes.settle("translategemma:12b")).toBe(false);
  });
});
