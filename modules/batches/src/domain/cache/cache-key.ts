import type { Option } from "@lambe/kernel/option";
import type { Shortening } from "@lambe/translation/domain/contract/segment";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";

const SEPARATOR = "\u001f";

export interface CacheKeyParts {
  sourceMarkup: string;
  source: Option<LanguageCode>;
  target: LanguageCode;
  scope: string;
  providerId: string;
  model: string;
  promptVersion: string;
  shortening?: Shortening;
  glossaryId?: string;
}

export function cacheKey(parts: CacheKeyParts): string {
  const { shortening, glossaryId } = parts;
  const shorter = shortening ? [`${shortening.maxLength}`, shortening.draft] : [];

  return [
    parts.sourceMarkup,
    parts.source.map((language) => language.value).unwrapOr(""),
    parts.target.value,
    parts.scope,
    parts.providerId,
    parts.model,
    parts.promptVersion,
    ...shorter,
    ...(glossaryId ? [glossaryId] : []),
  ].join(SEPARATOR);
}
