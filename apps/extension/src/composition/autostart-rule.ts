import type { AutostartRule } from "@lambe/captions/application/sessions/caption-autostart.service";
import { ChannelId } from "@lambe/captions/domain/playback/value-objects/channel-id.vo";
import { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { CaptionStart } from "../settings/caption-start";

export function autostartRuleOf(
  settings: { consentAt?: number | undefined; captionStart: CaptionStart },
  target: LanguageCode,
): Option<AutostartRule> {
  if (settings.consentAt === undefined) return Option.none();

  return Option.some({
    always: settings.captionStart.always,
    channels: settings.captionStart.channels.map(({ id }) => ChannelId.create(id).getValue()),
    target,
  });
}
