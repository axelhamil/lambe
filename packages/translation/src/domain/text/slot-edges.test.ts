import { expect, test } from "bun:test";
import { fitSlots } from "./slot-edges";

test.each([
  [
    "a_comma_moved_to_the_link_before_it",
    ["In the ", "modern era", ", cairns are landmarks"],
    ["Dans l'", "ère moderne,", "les cairns sont des repères"],
    "Dans l' ère moderne, les cairns sont des repères",
  ],
  [
    "a_comma_without_its_space",
    ["modern era", ", cairns"],
    ["ère moderne", ",les cairns"],
    "ère moderne, les cairns",
  ],
  [
    "a_full_stop_moved_to_the_link_before_it",
    ["trail markers", ". They vary"],
    ["balises de sentiers.", "Ils varient"],
    "balises de sentiers. Ils varient",
  ],
  ["a_comma_moved_after_the_link", ["Hello, ", "world"], ["Bonjour", ", monde"], "Bonjour, monde"],
  [
    "a_natural_comma_with_its_space",
    ["In 2020", " cairns fell"],
    ["En 2020,", "les cairns sont tombés"],
    "En 2020, les cairns sont tombés",
  ],
  ["no_break_spaces", ["Page\u00a0", "12"], ["Page", "12"], "Page\u00a012"],
  ["full_width_marks", ["modern era", ", cairns"], ["现代", "，石堆"], "现代，石堆"],
  [
    "a_piece_made_of_marks_only",
    ["cairns", ", ", "towers"],
    ["cairns", ",", "tours"],
    "cairns, tours",
  ],
  [
    "a_name_that_starts_with_a_dot",
    ["Edit ", ".env files"],
    ["Modifiez", ".env (fichiers)"],
    "Modifiez .env (fichiers)",
  ],
])("no_space_is_lost: %s", (_name, slots, translated, expected) => {
  expect(fitSlots(slots, translated).join("")).toBe(expected);
});
