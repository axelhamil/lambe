import { describe, expect, test } from "bun:test";
import { draftText } from "./draft-text";

const SOURCE = "Forks share code with upstream and keep their own history.";

describe("draftText", () => {
  test("whole_words_replace_the_start_and_the_rest_of_the_original_stays", () => {
    expect(draftText(SOURCE, "Les forks partagent du co").toUndefined()).toBe(
      "Les forks partagent du and keep their own history.",
    );
  });

  test("nothing_is_shown_before_the_first_whole_word", () => {
    expect(draftText(SOURCE, "Les").isNone()).toBe(true);
  });

  test("a_translation_longer_than_the_original_leaves_no_original_behind", () => {
    const words = `${"Les forks partagent leur code avec le dépôt ".repeat(2)}`;

    expect(draftText(SOURCE, words).toUndefined()).toBe(words.trim());
  });

  test("text_without_spaces_is_cut_by_its_width_on_both_sides", () => {
    expect(draftText("Forks share code.", "分支共享").toUndefined()).toBe("分支共享 code.");
    expect(draftText("分支与上游共享代码", "Forks sh").toUndefined()).toBe("Forks 上游共享代码");
  });
});
