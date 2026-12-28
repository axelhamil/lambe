import type { EventBus } from "@lambe/kernel/event-bus";
import { CaptionStyleChangedEvent } from "@lambe/settings/domain/settings-in-use/events/caption-style-changed.event";
import { SettingsChangedEvent } from "@lambe/settings/domain/settings-in-use/events/settings-changed.event";
import { TargetLanguageChangedEvent } from "@lambe/settings/domain/settings-in-use/events/target-language-changed.event";
import { ChangeTargetOnTargetLanguageChanged } from "./event-handlers/change-target.on-target-language-changed";
import { FollowStartOnSettingsChanged } from "./event-handlers/follow-start.on-settings-changed";
import { RestyleCaptionsOnCaptionStyleChanged } from "./event-handlers/restyle-captions.on-caption-style-changed";
import type { CaptionControls } from "./ports/caption-controls";
import type { PlayerCaptions } from "./ports/player-captions";
import type { CaptionStartChoice } from "./sessions/caption-start-choice";

export interface FollowCaptionSettingsDeps {
  events: EventBus;
  captions: PlayerCaptions;
  choice: CaptionStartChoice;
  controls: Pick<CaptionControls, "showStyle">;
}

export function followCaptionSettings(deps: FollowCaptionSettingsDeps): void {
  const { events, captions, choice, controls } = deps;
  const changeTarget = new ChangeTargetOnTargetLanguageChanged(captions);
  const restyle = new RestyleCaptionsOnCaptionStyleChanged(controls);
  const followStart = new FollowStartOnSettingsChanged(choice);

  events.subscribe(TargetLanguageChangedEvent, (event) => changeTarget.handle(event));
  events.subscribe(CaptionStyleChangedEvent, (event) => restyle.handle(event));
  events.subscribe(SettingsChangedEvent, (event) => followStart.handle(event));
}
