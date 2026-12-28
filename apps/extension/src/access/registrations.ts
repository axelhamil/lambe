import { Option } from "@lambe/kernel/option";
import type { Settings } from "@lambe/settings/domain/settings";
import type { SiteRule } from "@lambe/settings/domain/sites/site-rule";
import { isWebProtocol } from "@lambe/translation/domain/web/web-url";
import {
  OPTIONAL_HOSTS,
  PAGE_SCRIPT,
  YOUTUBE_CSS,
  YOUTUBE_EMBED_MATCHES,
  YOUTUBE_MAIN_SCRIPT,
  YOUTUBE_MATCHES,
  YOUTUBE_SCRIPT,
} from "../permissions";
import { sitePatternOf } from "./web-origin";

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

interface MatchPattern {
  scheme: string;
  host: string;
  path: string;
}

const ALL_URLS = "<all_urls>";

const PATTERN = /^([^:/]+):\/\/([^/]*)(\/.*)$/;

const SITE_PREFIX = "lambe-site:";

function patternOf(pattern: string): Option<MatchPattern> {
  const [, scheme, host, path] = PATTERN.exec(pattern) ?? [];

  if (scheme === undefined || host === undefined || path === undefined) return Option.none();

  return Option.some({ scheme, host, path });
}

function schemeCovers(granted: string, scheme: string): boolean {
  return granted === scheme || (granted === "*" && isWebProtocol(`${scheme}:`));
}

function hostCovers(granted: string, host: string): boolean {
  if (granted === "*" || granted === host) return true;

  if (!granted.startsWith("*.")) return false;

  const domain = granted.slice(2);

  return host === domain || host.endsWith(`.${domain}`);
}

function covers(granted: MatchPattern, wanted: MatchPattern): boolean {
  return (
    schemeCovers(granted.scheme, wanted.scheme) &&
    hostCovers(granted.host, wanted.host) &&
    (granted.path === "/*" || granted.path === wanted.path)
  );
}

export function isGranted(granted: string[], pattern: string): boolean {
  if (granted.includes(ALL_URLS)) return true;

  return patternOf(pattern)
    .map((wanted) =>
      granted.some((origin) =>
        patternOf(origin)
          .map((grant) => covers(grant, wanted))
          .unwrapOr(false),
      ),
    )
    .unwrapOr(false);
}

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

function siteRegistration(rule: SiteRule, granted: string[]): Registration[] {
  if (!rule.autoTranslate && !rule.hideBubble) return [];

  return sitePatternOf(rule.origin)
    .map((match) =>
      isGranted(granted, match)
        ? [registration(`${SITE_PREFIX}${rule.origin}`, PAGE_SCRIPT, [match])]
        : [],
    )
    .unwrapOr([]);
}

export function desiredRegistrations(settings: Settings, granted: string[]): Registration[] {
  const allowed = (matches: string[]): boolean =>
    matches.every((pattern) => isGranted(granted, pattern));

  const youtube = settings.youtube && allowed(YOUTUBE_MATCHES) ? youtubeRegistrations(granted) : [];

  if (settings.bubbleEverywhere && allowed(OPTIONAL_HOSTS)) {
    return [registration("lambe-page", PAGE_SCRIPT, OPTIONAL_HOSTS), ...youtube];
  }

  return [...settings.sites.flatMap((rule) => siteRegistration(rule, granted)), ...youtube];
}
