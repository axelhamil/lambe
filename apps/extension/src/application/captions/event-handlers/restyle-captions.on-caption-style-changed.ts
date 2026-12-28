import type { CaptionStyleChangedEvent } from "@lambe/settings/domain/settings-in-use/events/caption-style-changed.event";
import type { CaptionControls } from "../ports/caption-controls";

export class RestyleCaptionsOnCaptionStyleChanged {
  public constructor(private readonly controls: Pick<CaptionControls, "showStyle">) {}

  public handle({ payload }: CaptionStyleChangedEvent): void {
    this.controls.showStyle(payload.style);
  }
}
