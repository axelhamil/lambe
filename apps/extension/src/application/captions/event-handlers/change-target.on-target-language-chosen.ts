import type { TargetLanguageChosenEvent } from "@lambe/settings/domain/settings-in-use/events/target-language-chosen.event";
import type { PlayerCaptions } from "../ports/player-captions";

export class ChangeTargetOnTargetLanguageChosen {
  public constructor(private readonly captions: Pick<PlayerCaptions, "changeTarget">) {}

  public handle({ payload }: TargetLanguageChosenEvent): void {
    this.captions.changeTarget(payload.target);
  }
}
