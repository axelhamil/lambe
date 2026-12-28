import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { Settings } from "../../domain/settings";
import type { SettingsInUse } from "../../domain/settings-in-use/settings-in-use.aggregate";

export class ReceiveSettingsUseCase {
  public constructor(
    private readonly inUse: SettingsInUse,
    private readonly events: EventPublisher,
  ) {}

  public execute(settings: Settings): void {
    this.inUse.replaceWith(settings);
    this.events.publish(this.inUse.pullDomainEvents());
  }
}
