import { expect, test } from "bun:test";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { autostartRuleOf } from "./autostart-rule";

test("without_consent_there_is_no_rule", () => {
  const captionStart = { always: true, channels: [] };
  const target = LanguageCode.create("fr").getValue();

  expect(autostartRuleOf({ captionStart }, target).isNone()).toBe(true);
  expect(autostartRuleOf({ captionStart, consentAt: 1 }, target).isSome()).toBe(true);
});
