import type { PassageKeyChangedEvent } from "@lambe/settings/domain/settings-in-use/events/passage-key-changed.event";
import type { PassageKeyHold } from "../ports/passage-key-hold";

export class ChangePassageKeyOnPassageKeyChanged {
  public constructor(private readonly hold: PassageKeyHold) {}

  public handle({ payload }: PassageKeyChangedEvent): void {
    this.hold.follow(payload.passageKey);
  }
}
