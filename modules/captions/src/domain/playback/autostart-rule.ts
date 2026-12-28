import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { ChannelId } from "./value-objects/channel-id.vo";
import { needsTranslation, type WatchedVideo } from "./watched-video";

export interface AutostartRule {
  always: boolean;
  channels: ChannelId[];
  target: LanguageCode;
}

export function ruleSignature({ always, channels, target }: AutostartRule): string {
  return [always, target.value, ...channels.map((channel) => channel.value)].join(" ");
}

export function canEverStart({ always, channels }: AutostartRule): boolean {
  return always || channels.length > 0;
}

function covers(rule: AutostartRule, video: WatchedVideo): boolean {
  if (rule.always) return true;

  return video.channel
    .map(({ id }) => rule.channels.some((channel) => channel.value === id.value))
    .unwrapOr(false);
}

export function mayStart(rule: AutostartRule, video: WatchedVideo): boolean {
  return covers(rule, video) && needsTranslation(video, rule.target);
}
