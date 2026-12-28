import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { Option } from "@lambe/kernel/option";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { AutomaticStart } from "../services/automatic-start";
import type { TrackTranslation } from "../sessions/track-translation";

export interface PlayheadMove {
  playheadMs: Option<number>;
  seeked: boolean;
}

export class FollowPlayheadUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly translation: TrackTranslation,
    private readonly automaticStart: AutomaticStart,
    private readonly events: EventPublisher,
  ) {}

  public execute({ playheadMs, seeked }: PlayheadMove): void {
    if (playheadMs.isNone()) return;

    if (seeked) this.translation.seek(playheadMs.unwrap());
    else this.translation.follow(playheadMs.unwrap());

    this.automaticStart.attempt();
    this.events.publish(this.captions.pullDomainEvents());
  }
}
