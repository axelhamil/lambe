import { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "./value-objects/language-code.vo";

const MIN_RELIABLE_CHAR_COUNT = 12;

const MIN_FOREIGN_CHAR_COUNT = 40;

interface SkipInput {
  declared: Option<LanguageCode>;
  detected: Option<LanguageCode>;
  target: LanguageCode;
  charCount: number;
}

export function isTooShortToDetect(charCount: number): boolean {
  return charCount < MIN_RELIABLE_CHAR_COUNT;
}

interface ForeignInput {
  declared: Option<LanguageCode>;
  detected: Option<LanguageCode>;
  page: Option<LanguageCode>;
  charCount: number;
}

export function foreignLanguageOf({
  declared,
  detected,
  page,
  charCount,
}: ForeignInput): Option<LanguageCode> {
  if (page.isNone()) return Option.none();

  const agreed = declared.filter((code) =>
    detected.map((found) => found.sharesPrimarySubtagWith(code)).unwrapOr(true),
  );
  const language =
    charCount < MIN_FOREIGN_CHAR_COUNT ? agreed : detected.isSome() ? detected : declared;

  return language.filter((code) => !code.sharesPrimarySubtagWith(page.unwrap()));
}

export function shouldSkipBlock({ declared, detected, target, charCount }: SkipInput): boolean {
  const language = isTooShortToDetect(charCount) || detected.isNone() ? declared : detected;

  return language.map((code) => code.sharesPrimarySubtagWith(target)).unwrapOr(false);
}
