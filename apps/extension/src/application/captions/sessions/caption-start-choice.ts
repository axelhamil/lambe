import {
  DEFAULT_CAPTION_START,
  startsOnChannel,
} from "@lambe/settings/domain/captions/caption-start";
import type { Settings } from "@lambe/settings/domain/settings";
import { toRuntimeConfig } from "../../runtime-config";
import { autostartRuleOf } from "../autostart-rule";
import type { CaptionControls } from "../ports/caption-controls";
import type { PlayerCaptions } from "../ports/player-captions";

export class CaptionStartChoice {
  private start = DEFAULT_CAPTION_START;

  public constructor(
    private readonly captions: PlayerCaptions,
    private readonly controls: Pick<CaptionControls, "showStart">,
  ) {}

  public follow(settings: Settings): void {
    this.start = settings.captionStart;
    this.captions.followStart(autostartRuleOf(settings, toRuntimeConfig(settings).target));
    this.show();
  }

  public show(): void {
    this.controls.showStart({
      always: this.start.always,
      channel: this.captions.channel().map(({ id }) => startsOnChannel(this.start, id.value)),
    });
  }
}
