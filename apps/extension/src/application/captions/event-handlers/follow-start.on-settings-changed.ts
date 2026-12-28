import type { SettingsChangedEvent } from "@lambe/settings/domain/settings-in-use/events/settings-changed.event";
import type { CaptionStartChoice } from "../sessions/caption-start-choice";

export class FollowStartOnSettingsChanged {
  public constructor(private readonly choice: CaptionStartChoice) {}

  public handle({ payload }: SettingsChangedEvent): void {
    this.choice.follow(payload.settings);
  }
}
