export const SECTIONS = [
  "provider",
  "translation",
  "sites",
  "youtube",
  "prompt",
  "cache",
  "shortcut",
  "privacy",
] as const;

export type SectionId = (typeof SECTIONS)[number];
