import type { AutostartRule } from "@lambe/captions/application/sessions/caption-autostart.service";
import type { VideoChannel } from "@lambe/captions/domain/playback/watched-video";
import type { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";

export interface PlayerCaptions {
  isShown(): boolean;
  channel(): Option<VideoChannel>;
  warmUp(): void;
  toggle(): Promise<void>;
  retry(): boolean;
  changeTarget(target: LanguageCode): void;
  followStart(rule: Option<AutostartRule>): void;
  startNow(): void;
}
