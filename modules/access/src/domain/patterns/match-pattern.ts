import { Option } from "@lambe/kernel/option";
import { isWebProtocol } from "@lambe/translation/domain/web/web-url";

interface MatchPattern {
  scheme: string;
  host: string;
  path: string;
}

const ALL_URLS = "<all_urls>";

const PATTERN = /^([^:/]+):\/\/([^/]*)(\/.*)$/;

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
