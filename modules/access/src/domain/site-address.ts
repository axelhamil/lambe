import { Option } from "@lambe/kernel/option";
import { webOriginOf } from "@lambe/translation/domain/web/web-url";

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

export function hasScheme(address: string): boolean {
  return HAS_SCHEME.test(address);
}

export function siteOriginOf(typed: string): Option<string> {
  const address = typed.trim();

  if (address === "") return Option.none();

  return webOriginOf(hasScheme(address) ? address : `https://${address}`);
}
