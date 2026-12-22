import type { TranslationMode } from "../settings/translation-mode";
import type { MessageKey } from "./t";

export const MODE_LABEL: Record<TranslationMode, MessageKey> = {
  fast: "options.provider.mode.fast",
  quality: "options.provider.mode.quality",
};
