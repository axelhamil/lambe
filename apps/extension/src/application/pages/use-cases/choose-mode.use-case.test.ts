import { describe, expect, test } from "bun:test";
import type { TranslationMode } from "@lambe/settings/domain/models/translation-mode";
import type { PageChange } from "@lambe/settings/domain/settings-change";
import { ModeChoice } from "../sessions/mode-choice";
import { ChooseModeUseCase } from "./choose-mode.use-case";

const modelOf = (change: PageChange): string | undefined =>
  change.kind === "model" ? change.model : undefined;

function modesOver(installedModels: () => Promise<string[] | undefined>) {
  const saved: (string | undefined)[][] = [];
  const choice = new ModeChoice(() => {});
  const chooseMode = new ChooseModeUseCase({
    choice,
    save: async (change) => {
      saved.push([modelOf(change)]);

      return true;
    },
    installedModels,
    currentModel: () => "translategemma:12b",
  });
  const modes = {
    choose: (mode: TranslationMode) => chooseMode.execute(mode),
    settle: (model: string) => choice.settle(model),
    view: () => choice.view(),
  };

  return { modes, saved };
}

const setup = (models: string[] | undefined) => modesOver(async () => models);

describe("mode switch", () => {
  test("a_mode_whose_model_is_missing_changes_nothing_and_says_so", async () => {
    const { modes, saved } = setup(["translategemma:12b"]);

    await modes.choose("fast");

    expect(saved).toEqual([]);
    expect(modes.view().missing.toUndefined()).toBe("fast");
    expect(modes.view().asked.isNone()).toBe(true);
  });

  test("an_unknown_list_does_not_block_the_change", async () => {
    const { modes, saved } = setup(undefined);

    await modes.choose("fast");

    expect(saved).toEqual([["translategemma:4b"]]);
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
    const { modes, saved } = modesOver(() => new Promise((resolve) => answers.push(resolve)));
    const both = [modes.choose("fast"), modes.choose("quality")];

    for (const answer of answers) answer(["translategemma:4b", "translategemma:12b"]);

    await Promise.all(both);

    expect(saved).toEqual([["translategemma:12b"]]);
    expect(modes.view().asked.isNone()).toBe(true);
    expect(modes.settle("translategemma:12b")).toBe(false);
  });
});
