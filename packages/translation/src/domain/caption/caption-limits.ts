import type { LanguageCode } from "../language/value-objects/language-code.vo";

export const LINE_COLUMNS = 42;

export const MAX_LINES = 2;

export const MIN_DURATION_MS = Math.ceil((5 / 6) * 1000);

export const MAX_DURATION_MS = 7000;

export const MIN_GAP_MS = 500;

export const LINGER_MS = 500;

const COLUMNS_BY_LANGUAGE: Record<string, number> = { ja: 26, zh: 32, ko: 32, th: 35 };

const ZERO_WIDTH = /[\p{M}\p{Cf}]/u;

const DOUBLE_WIDTH =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Emoji_Presentation}\u3000-\u303f\uff01-\uff60]/u;

function columnsOfCharacter(character: string): number {
  if (ZERO_WIDTH.test(character)) return 0;

  return DOUBLE_WIDTH.test(character) ? 2 : 1;
}

export function columnsOf(text: string): number {
  return Array.from(text).reduce((sum, character) => sum + columnsOfCharacter(character), 0);
}

export function lineColumnsFor(language: LanguageCode): number {
  return COLUMNS_BY_LANGUAGE[language.primarySubtag()] ?? LINE_COLUMNS;
}
