import type { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "./value-objects/language-code.vo";

const MIN_RELIABLE_CHAR_COUNT = 12;

interface SkipInput {
  declared: Option<LanguageCode>;
  detected: Option<LanguageCode>;
  target: LanguageCode;
  charCount: number;
}

export function isTooShortToDetect(charCount: number): boolean {
  return charCount < MIN_RELIABLE_CHAR_COUNT;
}

export function shouldSkipBlock({ declared, detected, target, charCount }: SkipInput): boolean {
  const language = isTooShortToDetect(charCount) || detected.isNone() ? declared : detected;

  return language.map((code) => code.sharesPrimarySubtagWith(target)).unwrapOr(false);
}
