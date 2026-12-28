import type { CaptionStyle } from "@lambe/settings/domain/captions/caption-style";
import type { MessageKey } from "./t";

export const CAPTION_SIZE_LABEL: Record<CaptionStyle["size"], MessageKey> = {
  small: "youtube.size.small",
  normal: "youtube.size.normal",
  large: "youtube.size.large",
  largest: "youtube.size.largest",
};

export const CAPTION_BACKGROUND_LABEL: Record<CaptionStyle["background"], MessageKey> = {
  none: "youtube.background.none",
  light: "youtube.background.light",
  medium: "youtube.background.medium",
  strong: "youtube.background.strong",
  full: "youtube.background.full",
};
