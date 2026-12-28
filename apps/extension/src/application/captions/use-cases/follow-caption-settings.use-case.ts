import type { Settings } from "@lambe/settings/domain/settings";
import { toRuntimeConfig } from "../../runtime-config";
import type { CaptionControls } from "../ports/caption-controls";
import type { PlayerCaptions } from "../ports/player-captions";
import type { CaptionStartChoice } from "../sessions/caption-start-choice";

export interface FollowCaptionSettingsDeps {
  captions: PlayerCaptions;
  choice: CaptionStartChoice;
  controls: Pick<CaptionControls, "showStyle">;
}

export class FollowCaptionSettingsUseCase {
  public constructor(private readonly deps: FollowCaptionSettingsDeps) {}

  public execute(settings: Settings): void {
    const { captions, choice, controls } = this.deps;

    captions.changeTarget(toRuntimeConfig(settings).target);
    choice.follow(settings);
    controls.showStyle(settings.captionStyle);
  }
}
