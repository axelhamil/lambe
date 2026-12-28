import type { Option } from "@lambe/kernel/option";
import type { AccessNeeds } from "./access-needs";
import { LOCAL_HOSTS, OPTIONAL_HOSTS, YOUTUBE_HOSTS } from "./hosts";
import { isGranted } from "./patterns/match-pattern";
import { remotePatternOf, sitePatternOf } from "./patterns/site-pattern";

export type KeptReason = "neededElsewhere" | "httpSites";

type Release = { kind: "remove" } | { kind: "skip" } | { kind: "keep"; reason: KeptReason };

export interface ReleasePlan {
  removed: string[];
  kept: KeptReason[];
}

export function patternsOf(pattern: Option<string>): string[] {
  return pattern.map((found) => [found]).unwrapOr([]);
}

function neededOrigins(needs: AccessNeeds): string[] {
  const sites = needs.sites
    .filter((rule) => rule.autoTranslate || rule.hideBubble)
    .flatMap((rule) => patternsOf(sitePatternOf(rule.origin)));

  return [
    ...(needs.bubbleEverywhere ? OPTIONAL_HOSTS : []),
    ...(needs.youtube ? YOUTUBE_HOSTS : []),
    ...patternsOf(remotePatternOf(needs.provider.baseUrl)),
    ...sites,
  ];
}

function stillNeeded(origin: string, needed: string[]): boolean {
  return isGranted(needed, origin) || needed.some((pattern) => isGranted([origin], pattern));
}

function isLocalOnly(origin: string): boolean {
  return isGranted(LOCAL_HOSTS, origin);
}

function coversLocalHosts(origin: string): boolean {
  return LOCAL_HOSTS.some((local) => isGranted([origin], local));
}

function releaseOf(origin: string, needed: string[]): Release {
  if (isLocalOnly(origin)) return { kind: "skip" };

  if (stillNeeded(origin, needed)) return { kind: "keep", reason: "neededElsewhere" };

  if (coversLocalHosts(origin)) return { kind: "keep", reason: "httpSites" };

  return { kind: "remove" };
}

export function releasePlan(origins: string[], needs: AccessNeeds): ReleasePlan {
  const needed = neededOrigins(needs);
  const releases = origins.map((origin) => ({ origin, release: releaseOf(origin, needed) }));

  return {
    removed: releases.flatMap(({ origin, release }) => (release.kind === "remove" ? [origin] : [])),
    kept: releases.flatMap(({ release }) => (release.kind === "keep" ? [release.reason] : [])),
  };
}
