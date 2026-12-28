import type { TargetLanguageChangedEvent } from "@lambe/settings/domain/settings-in-use/events/target-language-changed.event";
import type { PlayerCaptions } from "../ports/player-captions";

export class ChangeTargetOnTargetLanguageChanged {
  public constructor(private readonly captions: Pick<PlayerCaptions, "changeTarget">) {}

  public handle({ payload }: TargetLanguageChangedEvent): void {
    this.captions.changeTarget(payload.target);
  }
}
