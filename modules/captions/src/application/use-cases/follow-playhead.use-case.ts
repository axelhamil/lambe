import type { Option } from "@lambe/kernel/option";
import type { AutomaticStart } from "../services/automatic-start";
import type { TrackTranslation } from "../sessions/track-translation";

export interface PlayheadMove {
  playheadMs: Option<number>;
  seeked: boolean;
}

export class FollowPlayheadUseCase {
  public constructor(
    private readonly translation: TrackTranslation,
    private readonly automaticStart: AutomaticStart,
  ) {}

  public execute({ playheadMs, seeked }: PlayheadMove): void {
    if (playheadMs.isNone()) return;

    if (seeked) this.translation.seek(playheadMs.unwrap());
    else this.translation.follow(playheadMs.unwrap());

    this.automaticStart.attempt();
  }
}
