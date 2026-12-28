import type { Option } from "@lambe/kernel/option";
import type { CaptionStyle } from "@lambe/settings/domain/captions/caption-style";

export interface CaptionStartView {
  always: boolean;
  channel: Option<boolean>;
}

export interface CaptionControls {
  showStart(view: CaptionStartView): void;
  showStyle(style: CaptionStyle): void;
}
