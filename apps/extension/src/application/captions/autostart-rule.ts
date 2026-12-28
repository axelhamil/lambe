import type { AutostartRuleInput } from "@lambe/captions/application/use-cases/change-autostart-rule.use-case";
import { Option } from "@lambe/kernel/option";
import type { CaptionStart } from "@lambe/settings/domain/captions/caption-start";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";

export function autostartRuleOf(
  settings: { consentAt?: number | undefined; captionStart: CaptionStart },
  target: LanguageCode,
): Option<AutostartRuleInput> {
  if (settings.consentAt === undefined) return Option.none();

  return Option.some({
    always: settings.captionStart.always,
    channels: settings.captionStart.channels.map(({ id }) => id),
    target: target.value,
  });
}
