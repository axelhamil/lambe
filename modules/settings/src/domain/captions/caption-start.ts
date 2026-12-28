import { z } from "zod/mini";

const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;

export const startChannelSchema = z.object({
  id: z.string().check(z.regex(CHANNEL_ID, "Channel id must be the 24 character YouTube id.")),
  name: z.string(),
});

export const captionStartSchema = z.object({
  always: z.boolean(),
  channels: z.array(startChannelSchema),
});

export type StartChannel = z.output<typeof startChannelSchema>;

export type CaptionStart = z.output<typeof captionStartSchema>;

export const DEFAULT_CAPTION_START: CaptionStart = { always: false, channels: [] };

export function startsOnChannel(start: CaptionStart, id: string): boolean {
  return start.channels.some((channel) => channel.id === id);
}

export function withChannel(start: CaptionStart, channel: StartChannel): CaptionStart {
  return { ...start, channels: [...withoutChannel(start, channel.id).channels, channel] };
}

export function withoutChannel(start: CaptionStart, id: string): CaptionStart {
  return { ...start, channels: start.channels.filter((channel) => channel.id !== id) };
}
