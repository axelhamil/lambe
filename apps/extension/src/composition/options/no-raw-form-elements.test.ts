import { expect, test } from "bun:test";
import { uiLinesMatching } from "../../../test-setup/ui-sources";

test("no_raw_form_elements_in_options", () => {
  expect(uiLinesMatching([/<(button|input|select|textarea)([\s>/]|$)/])).toEqual([]);
});
