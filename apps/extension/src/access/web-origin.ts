import type { Option } from "@lambe/kernel/option";
import { webUrlOf } from "@lambe/translation/domain/web/web-url";
import { LOCAL_HOSTNAMES } from "../permissions";

export function isLocalHost(hostname: string): boolean {
  return LOCAL_HOSTNAMES.includes(hostname);
}

export function sitePatternOf(origin: string): Option<string> {
  return webUrlOf(origin).map((url) => `${url.protocol}//${url.hostname}/*`);
}

export function remotePatternOf(baseUrl: string): Option<string> {
  return webUrlOf(baseUrl)
    .filter((url) => url.protocol !== "http:" || !isLocalHost(url.hostname))
    .flatMap((url) => sitePatternOf(url.origin));
}

export function extensionOriginOf(extensionId: string): string {
  return `chrome-extension://${extensionId}`;
}
