import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { PageReading } from "../services/page-reading";
import type { BlockRequests } from "../sessions/block-requests";

export class TranslateMenusUseCase {
  public constructor(
    private readonly page: PageTranslation,
    private readonly reading: PageReading,
    private readonly requests: BlockRequests,
    private readonly events: EventPublisher,
  ) {}

  public async execute(): Promise<void> {
    this.page.askMenus();

    const wasShown = this.page.isShowingTranslation();

    if (wasShown) this.reading.resume();
    else this.reading.showTranslation();

    this.events.publish(this.page.pullDomainEvents());

    if (wasShown) this.requests.schedule();
    else await this.reading.send();
  }
}
