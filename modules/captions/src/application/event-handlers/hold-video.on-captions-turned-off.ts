import type { CaptionsTurnedOffEvent } from "../../domain/captions/events/captions-turned-off.event";
import type { Autostart } from "../../domain/playback/autostart.aggregate";

export class HoldVideoOnCaptionsTurnedOff {
  public constructor(private readonly autostart: Autostart) {}

  public handle({ payload }: CaptionsTurnedOffEvent): void {
    if (payload.byUser) this.autostart.hold();
  }
}
