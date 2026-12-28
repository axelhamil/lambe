import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { PageReading } from "../services/page-reading";
import type { PageOpening } from "../sessions/page-opening";

export class ClosePageUseCase {
  public constructor(
    private readonly page: PageTranslation,
    private readonly opening: PageOpening,
    private readonly reading: PageReading,
    private readonly events: EventPublisher,
  ) {}

  public execute(): void {
    this.opening.close();
    this.reading.showOriginal();
    this.events.publish(this.page.pullDomainEvents());
  }
}
