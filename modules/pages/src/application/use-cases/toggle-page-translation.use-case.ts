import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { PageReading } from "../services/page-reading";

export class TogglePageTranslationUseCase {
  public constructor(
    private readonly page: PageTranslation,
    private readonly reading: PageReading,
    private readonly events: EventPublisher,
  ) {}

  public async execute(): Promise<void> {
    if (this.page.isShowingTranslation()) this.reading.showOriginal();
    else this.reading.showTranslation();

    this.events.publish(this.page.pullDomainEvents());

    if (this.page.isShowingTranslation()) await this.reading.send();
  }
}
