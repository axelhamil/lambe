import type { CaptionsTurnedOnEvent } from "../../domain/captions/events/captions-turned-on.event";
import type { Autostart } from "../../domain/playback/autostart.aggregate";

export class FollowStartOnCaptionsTurnedOn {
  public constructor(private readonly autostart: Autostart) {}

  public handle({ payload }: CaptionsTurnedOnEvent): void {
    this.autostart.followStart(payload.startedBy);
  }
}
