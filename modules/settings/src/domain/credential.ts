import type { Option } from "@lambe/kernel/option";
import { webOriginOf } from "@lambe/translation/domain/web/web-url";

export interface Credential {
  apiKey: string;
  origin: string;
}

export function keyFor(credential: Option<Credential>, baseUrl: string): Option<string> {
  const origin = webOriginOf(baseUrl);

  return credential
    .filter((stored) => origin.filter((wanted) => wanted === stored.origin).isSome())
    .map((stored) => stored.apiKey);
}
