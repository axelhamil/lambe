import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { PageSurface } from "../ports/page-surface";
import type { PageReading } from "../services/page-reading";
import type { BlockRequests } from "../sessions/block-requests";
import type { PageBlocks } from "../sessions/page-blocks";
import type { PageOpening } from "../sessions/page-opening";

export interface OutdatePageTranslationDeps {
  page: PageTranslation;
  surface: PageSurface;
  opening: PageOpening;
  blocks: PageBlocks;
  requests: BlockRequests;
  reading: PageReading;
  events: EventPublisher;
}

export class OutdatePageTranslationUseCase {
  public constructor(private readonly deps: OutdatePageTranslationDeps) {}

  public execute(): void {
    const { blocks, events, opening, page, reading, requests, surface } = this.deps;

    if (!opening.hasStarted()) return;

    for (const { id } of blocks.settledBlocks()) surface.revert(id);

    if (page.wantsTranslation()) reading.restart();
    else this.restartPassages();

    events.publish(page.pullDomainEvents());
    requests.schedule();
  }

  private restartPassages(): void {
    const { blocks, page, reading } = this.deps;
    const waiting = page.waitingPassages().filter(({ value }) => !blocks.isPlain(value));

    reading.startOver();
    page.leaveFailedPassages();

    for (const id of waiting) reading.askPassage(id);
  }
}
