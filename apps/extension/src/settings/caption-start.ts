import type { AutostartRuleInput } from "@lambe/captions/application/use-cases/change-autostart-rule.use-case";
import { ChannelId } from "@lambe/captions/domain/playback/value-objects/channel-id.vo";
import { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { z } from "zod/mini";

export const startChannelSchema = z.object({
  id: z.string().check(
    z.refine((value) => ChannelId.create(value).isSuccess, {
      message: "Channel id must be the 24 character YouTube id.",
    }),
  ),
  name: z.string(),
});

export const captionStartSchema = z.object({
  always: z.boolean(),
  channels: z.array(startChannelSchema),
});

export type StartChannel = z.output<typeof startChannelSchema>;

export type CaptionStart = z.output<typeof captionStartSchema>;

export const DEFAULT_CAPTION_START: CaptionStart = { always: false, channels: [] };

export function startsOnChannel(start: CaptionStart, id: ChannelId): boolean {
  return start.channels.some((channel) => channel.id === id.value);
}

export function withChannel(start: CaptionStart, channel: StartChannel): CaptionStart {
  return { ...start, channels: [...withoutChannel(start, channel.id).channels, channel] };
}

export function withoutChannel(start: CaptionStart, id: string): CaptionStart {
  return { ...start, channels: start.channels.filter((channel) => channel.id !== id) };
}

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
