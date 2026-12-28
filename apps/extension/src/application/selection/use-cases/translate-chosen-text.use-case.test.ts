import { describe, expect, mock, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import type { TranslateSelectionUseCase } from "@lambe/selection/application/use-cases/translate-selection.use-case";
import type { SelectionView } from "@lambe/selection/domain/selection-translation/selection-view";
import { defaultSettings } from "@lambe/settings/domain/settings";
import type { ChosenText, SelectionReading } from "../ports/chosen-texts";
import { SelectionTurn } from "../sessions/selection-turn";
import { TranslateChosenTextUseCase } from "./translate-chosen-text.use-case";

const translated = (untranslated: number): SelectionView => ({
  kind: "translated",
  text: "Bonjour",
  untranslated,
});

const NOTHING: SelectionReading = { kind: "nothing" };

const typedText = (change: Partial<ChosenText> = {}) => {
  const replace = mock(async (_translation: string) => true);

  return {
    replace,
    typed: { text: "Hello", box: () => undefined, isFocused: () => true, replace, ...change },
  };
};

function choosing(selected: SelectionReading, typed?: ChosenText) {
  const requested: Parameters<TranslateSelectionUseCase["execute"]>[0][] = [];
  const answers: ((view: SelectionView) => void)[] = [];
  const shown: string[] = [];
  const refused: string[] = [];
  const close = mock(() => {});
  const translate = new TranslateChosenTextUseCase({
    settings: {
      load: async () => ({ settings: defaultSettings("fr"), problem: Option.none() }),
      subscribe: () => () => {},
    },
    texts: { selected: () => selected, typed: () => typed },
    card: {
      open: () => {},
      refuse: (reason) => void refused.push(reason),
      render: ({ kind }) => void shown.push(kind),
      close,
    },
    chooseDirection: { execute: async (_text, { reading }) => ({ from: reading, to: reading }) },
    translate: {
      execute: async (request, onView) => {
        requested.push(request);
        answers.push(onView);
      },
    },
    warmUp: () => {},
    turn: new SelectionTurn(),
    readPage: async () => ({
      brief: {
        kind: "page",
        host: "a.dev",
        url: "https://a.dev",
        title: "",
        description: "",
        headings: [],
        sourceLanguage: Option.none(),
      },
      seen: () => "",
    }),
    targetOr: (target) => target,
  });
  const answer = async (view: SelectionView, turn = 0): Promise<void> => {
    answers[turn]?.(view);
    await Promise.resolve();
  };

  return { translate, answer, requested, shown, refused, close };
}

describe("translating the chosen text", () => {
  test("a_private_field_is_refused_even_when_the_menu_sent_its_text", async () => {
    const card = choosing({ kind: "private" });

    await card.translate.execute("secret");

    expect(card.refused).toEqual(["private"]);
    expect(card.requested).toEqual([]);
  });

  test("the_text_the_menu_sent_wins_over_the_field_in_use", async () => {
    const card = choosing(NOTHING, typedText().typed);

    await card.translate.execute("Sent");

    expect(card.requested.map(({ text }) => text)).toEqual(["Sent"]);
  });

  test("a_whole_translation_replaces_the_text_of_the_field_in_use", async () => {
    const { typed, replace } = typedText();
    const card = choosing(NOTHING, typed);

    await card.translate.execute();
    await card.answer(translated(0));

    expect(replace.mock.calls).toEqual([["Bonjour"]]);
    expect(card.shown).toEqual([]);
  });

  test("a_partial_translation_or_a_field_left_meanwhile_is_only_shown", async () => {
    const partial = typedText();
    const left = typedText({ isFocused: () => false });

    for (const [{ typed, replace }, missing] of [
      [partial, 1],
      [left, 0],
    ] as const) {
      const card = choosing(NOTHING, typed);

      await card.translate.execute();
      await card.answer(translated(missing));

      expect(replace).not.toHaveBeenCalled();
      expect(card.shown).toEqual(["translated"]);
    }
  });

  test("a_text_chosen_later_drops_the_one_still_being_read", async () => {
    const card = choosing({ kind: "text", selected: { text: "Hello", box: () => undefined } });

    await Promise.all([card.translate.execute(), card.translate.execute()]);

    expect(card.requested).toHaveLength(1);
  });
});
