import type { LanguageCode } from "../language/value-objects/language-code.vo";
import { isInterfaceWordOf } from "./interface-words";
import { withoutMeasuresAndDates } from "./measures-and-dates";
import { isPlainToken } from "./plain-token";

const LONGEST_PLAIN_TEXT = 300;

export function hasNothingToTranslate(texts: string[], target: LanguageCode): boolean {
  const text = texts.join(" ").trim();

  if (text.length > LONGEST_PLAIN_TEXT) return false;

  const words = withoutMeasuresAndDates(text)
    .split(/\s+/)
    .filter((token) => !isPlainToken(token));

  return words.length === 0 || isInterfaceWordOf(target, words.join(" "));
}
