import { Option } from "@lambe/kernel/option";

export const TRANSLATION_MODES = ["fast", "quality"] as const;

export type TranslationMode = (typeof TRANSLATION_MODES)[number];

export const MODE_MODEL: Record<TranslationMode, string> = {
  fast: "translategemma:4b",
  quality: "translategemma:12b",
};

export interface ModelChoice {
  kind: string;
  model: string;
}

export function modeOf({ kind, model }: ModelChoice): Option<TranslationMode> {
  if (kind !== "ollama") return Option.none();

  return Option.fromNullable(TRANSLATION_MODES.find((mode) => MODE_MODEL[mode] === model.trim()));
}
