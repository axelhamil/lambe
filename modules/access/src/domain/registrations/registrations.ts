import type { AccessNeeds, SiteNeeds } from "../access-needs";
import {
  PAGE_SCRIPT,
  YOUTUBE_CSS,
  YOUTUBE_MAIN_SCRIPT,
  YOUTUBE_SCRIPT,
} from "../extension-scripts";
import { OPTIONAL_HOSTS, YOUTUBE_EMBED_MATCHES, YOUTUBE_MATCHES } from "../hosts";
import { isGranted } from "../patterns/match-pattern";
import { sitePatternOf } from "../patterns/site-pattern";

export interface Registration {
  id: string;
  js: string[];
  css: string[];
  matches: string[];
  excludeMatches: string[];
  world: "ISOLATED" | "MAIN";
  runAt: "document_start" | "document_end" | "document_idle";
  allFrames: boolean;
  persistAcrossSessions: boolean;
}

const SITE_PREFIX = "lambe-site:";

function registration(
  id: string,
  js: string,
  matches: string[],
  options: Partial<
    Pick<Registration, "css" | "excludeMatches" | "world" | "runAt" | "allFrames">
  > = {},
): Registration {
  return {
    id,
    js: [js],
    css: [],
    matches,
    excludeMatches: [],
    world: "ISOLATED",
    runAt: "document_idle",
    allFrames: false,
    persistAcrossSessions: true,
    ...options,
  };
}

function playerRegistrations(
  id: string,
  matches: string[],
  frames: Partial<Pick<Registration, "excludeMatches" | "allFrames">>,
): Registration[] {
  return [
    registration(`${id}-main`, YOUTUBE_MAIN_SCRIPT, matches, {
      world: "MAIN",
      runAt: "document_start",
      ...frames,
    }),
    registration(id, YOUTUBE_SCRIPT, matches, { css: [YOUTUBE_CSS], ...frames }),
  ];
}

function youtubeRegistrations(granted: string[]): Registration[] {
  const embeds = YOUTUBE_EMBED_MATCHES.filter((pattern) => isGranted(granted, pattern));

  return [
    ...playerRegistrations("lambe-youtube", YOUTUBE_MATCHES, {
      excludeMatches: YOUTUBE_EMBED_MATCHES.slice(0, 1),
    }),
    ...playerRegistrations("lambe-youtube-embed", embeds, { allFrames: true }),
  ];
}

function siteRegistration(rule: SiteNeeds, granted: string[]): Registration[] {
  if (!rule.autoTranslate && !rule.hideBubble) return [];

  return sitePatternOf(rule.origin)
    .map((match) =>
      isGranted(granted, match)
        ? [registration(`${SITE_PREFIX}${rule.origin}`, PAGE_SCRIPT, [match])]
        : [],
    )
    .unwrapOr([]);
}

export function desiredRegistrations(settings: AccessNeeds, granted: string[]): Registration[] {
  const allowed = (matches: string[]): boolean =>
    matches.every((pattern) => isGranted(granted, pattern));

  const youtube = settings.youtube && allowed(YOUTUBE_MATCHES) ? youtubeRegistrations(granted) : [];

  if (settings.bubbleEverywhere && allowed(OPTIONAL_HOSTS)) {
    return [registration("lambe-page", PAGE_SCRIPT, OPTIONAL_HOSTS), ...youtube];
  }

  return [...settings.sites.flatMap((rule) => siteRegistration(rule, granted)), ...youtube];
}
