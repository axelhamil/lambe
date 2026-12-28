import type { CaptionsFailedEvent } from "../../domain/captions/events/captions-failed.event";
import type { Autostart } from "../../domain/playback/autostart.aggregate";

export class HoldVideoOnCaptionsFailed {
  public constructor(private readonly autostart: Autostart) {}

  public handle(_failed: CaptionsFailedEvent): void {
    this.autostart.hold();
  }
}
