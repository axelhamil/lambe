import { expect, test } from "bun:test";
import { language } from "@lambe/translation/domain/testing/language";
import { autostartRuleOf } from "./autostart-rule";

test("without_consent_there_is_no_rule", () => {
  const captionStart = { always: true, channels: [] };
  const target = language("fr");

  expect(autostartRuleOf({ captionStart }, target).isNone()).toBe(true);
  expect(autostartRuleOf({ captionStart, consentAt: 1 }, target).isSome()).toBe(true);
});
