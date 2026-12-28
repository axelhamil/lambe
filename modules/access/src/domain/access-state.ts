import type { AccessNeeds } from "./access-needs";
import { OPTIONAL_HOSTS, YOUTUBE_EMBED_HOSTS, YOUTUBE_HOSTS, YOUTUBE_MATCHES } from "./hosts";
import { patternsOf } from "./needed-access";
import { isGranted } from "./patterns/match-pattern";
import { sitePatternOf } from "./patterns/site-pattern";

export interface ToggleState {
  on: boolean;
  permissionMissing: boolean;
}

function toggleState(on: boolean, granted: string[], patterns: string[]): ToggleState {
  return { on, permissionMissing: on && !patterns.every((pattern) => isGranted(granted, pattern)) };
}

export function bubbleEverywhereState(needs: AccessNeeds, granted: string[]): ToggleState {
  return toggleState(needs.bubbleEverywhere, granted, OPTIONAL_HOSTS);
}

export function youtubeState(needs: AccessNeeds, granted: string[]): ToggleState {
  return toggleState(needs.youtube, granted, YOUTUBE_MATCHES);
}

export function lacksSiteAccess(origin: string, granted: string[]): boolean {
  return toggleState(true, granted, patternsOf(sitePatternOf(origin))).permissionMissing;
}

export function lacksEmbeds(needs: AccessNeeds, granted: string[]): boolean {
  const { on, permissionMissing } = youtubeState(needs, granted);

  return on && !permissionMissing && !YOUTUBE_EMBED_HOSTS.every((host) => isGranted(granted, host));
}

export function disclosureOrigins(
  needs: Pick<AccessNeeds, "bubbleEverywhere" | "youtube">,
): string[] {
  if (needs.bubbleEverywhere) return OPTIONAL_HOSTS;

  if (needs.youtube) return YOUTUBE_HOSTS;

  return [];
}
