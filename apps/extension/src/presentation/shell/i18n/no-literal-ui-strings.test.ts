import { expect, test } from "bun:test";
import { uiLinesMatching } from "../../../../test-setup/ui-sources";

const LITERAL_SINKS = [
  /\.(textContent|title)\s*=\s*["'`]/,
  /setAttribute\(\s*["'](aria-label|aria-description|title)["']\s*,\s*["'`]/,
  /\s(aria-label|aria-description|title|placeholder|alt)="[^"]/,
];

test("no_literal_ui_strings_reach_the_dom", () => {
  expect(uiLinesMatching(LITERAL_SINKS)).toEqual([]);
});
