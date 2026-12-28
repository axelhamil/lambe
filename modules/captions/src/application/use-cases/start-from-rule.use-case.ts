import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { Autostart } from "../../domain/playback/autostart.aggregate";
import type { AutomaticStart } from "../services/automatic-start";

export class StartFromRuleUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly autostart: Autostart,
    private readonly automaticStart: AutomaticStart,
    private readonly events: EventPublisher,
  ) {}

  public execute(): void {
    this.autostart.decideAgain();
    this.automaticStart.attempt();
    this.events.publish(this.captions.pullDomainEvents());
  }
}
