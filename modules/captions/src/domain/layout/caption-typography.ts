import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";

const NO_BREAK_SPACE = "\u00a0";

const STRAIGHT_QUOTES = /(?<=^|[\s(])"([^\s"](?:[^"]*[^\s"])?)"(?=$|[\s.,;:!?…)])/g;

const CURLY_QUOTES = /“\s*([^“”]+?)\s*”/g;

const FRENCH_SPACING: [RegExp, string][] = [
  [STRAIGHT_QUOTES, "«$1»"],
  [CURLY_QUOTES, "«$1»"],
  [/«\s*/g, `«${NO_BREAK_SPACE}`],
  [/\s*»/g, `${NO_BREAK_SPACE}»`],
  [/([^\s?!;:])\s*([?!;:]+)(?=$|[\s)\]])/g, `$1${NO_BREAK_SPACE}$2`],
  [/(\d)\s*%(?!\w)/g, `$1${NO_BREAK_SPACE}%`],
];

const BREAKING_SPACES = /[^\S\u00a0\u202f]+/g;

export function typeset(text: string, language: LanguageCode): string {
  const flat = text.replace(BREAKING_SPACES, " ").trim();

  if (language.primarySubtag() !== "fr") return flat;

  return FRENCH_SPACING.reduce(
    (spaced, [pattern, replacement]) => spaced.replace(pattern, replacement),
    flat,
  );
}
