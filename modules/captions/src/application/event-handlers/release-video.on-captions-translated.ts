import type { CaptionsTranslatedEvent } from "../../domain/captions/events/captions-translated.event";
import type { Autostart } from "../../domain/playback/autostart.aggregate";

export class ReleaseVideoOnCaptionsTranslated {
  public constructor(private readonly autostart: Autostart) {}

  public handle(_translated: CaptionsTranslatedEvent): void {
    this.autostart.release();
  }
}
