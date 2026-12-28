import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { PageReading } from "../services/page-reading";
import type { PageBlocks } from "../sessions/page-blocks";
import type { PageOpening } from "../sessions/page-opening";

export class RetranslatePageUseCase {
  public constructor(
    private readonly page: PageTranslation,
    private readonly opening: PageOpening,
    private readonly blocks: PageBlocks,
    private readonly reading: PageReading,
    private readonly events: EventPublisher,
  ) {}

  public async execute(): Promise<void> {
    if (this.opening.isDone()) {
      this.blocks.refreshAll();
      this.reading.restart();
    } else {
      this.opening.refreshFirstScan();
      this.page.start();
    }

    this.events.publish(this.page.pullDomainEvents());
    await this.reading.send();
  }
}
