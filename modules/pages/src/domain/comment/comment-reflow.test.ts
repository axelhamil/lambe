import { expect, test } from "bun:test";
import { reflowLines } from "./comment-reflow";

test.each<[string, string, number[], string[]]>([
  [
    "two_lines_in_proportion_to_the_original_lengths",
    "fusionner la branche par défaut dans votre copie locale",
    [24, 20],
    ["fusionner la branche par défaut", "dans votre copie locale"],
  ],
  [
    "five_equal_lines_evenly",
    "a1 a2 b1 b2 c1 c2 d1 d2 e1 e2",
    [5, 5, 5, 5, 5],
    ["a1 a2", "b1 b2", "c1 c2", "d1 d2", "e1 e2"],
  ],
  [
    "every_line_non_empty_when_one_line_dominates",
    "alpha beta gamma delta",
    [200, 1, 1],
    ["alpha beta", "gamma", "delta"],
  ],
  ["fewer_words_than_lines_fills_the_first_lines", "fork it", [10, 10, 10], ["fork", "it", ""]],
  ["single_line_is_the_whole_sentence", "  sync the fork  ", [12], ["sync the fork"]],
  [
    "zero_length_lines_take_no_words",
    "one two three four",
    [9, 0, 9],
    ["one two", "", "three four"],
  ],
  ["one_word_goes_to_the_first_line", "solo", [5, 0, 5], ["solo", "", ""]],
])("reflowLines: %s", (_rule, sentence, lengths, expected) => {
  expect(reflowLines(sentence, lengths)).toEqual(expected);
});
