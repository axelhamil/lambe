import type { StartChannel } from "@lambe/settings/domain/captions/caption-start";
import { fold } from "../../shell/i18n/languages";

export const SEARCH_FROM = 9;

export function channelLabel({ id, name }: StartChannel): string {
  return name || id;
}

export function matchingChannels(channels: StartChannel[], query: string): StartChannel[] {
  const wanted = fold(query);

  return channels.filter((channel) => fold(channelLabel(channel)).includes(wanted));
}
