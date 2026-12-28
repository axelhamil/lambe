import { Option } from "@lambe/kernel/option";

const WEB_PROTOCOLS = new Set(["http:", "https:"]);

export function isWebProtocol(protocol: string): boolean {
  return WEB_PROTOCOLS.has(protocol);
}

export function webUrlOf(input: string): Option<URL> {
  return Option.fromNullable(URL.parse(input.trim())).filter(
    (url) => isWebProtocol(url.protocol) && url.hostname !== "",
  );
}

export function webOriginOf(input: string): Option<string> {
  return webUrlOf(input).map((url) => url.origin);
}
