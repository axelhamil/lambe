import type { EventPublisher } from "@lambe/kernel/event-bus";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { PageReading } from "../services/page-reading";
import type { BlockRequests } from "../sessions/block-requests";

export class RetryPageTranslationUseCase {
  public constructor(
    private readonly page: PageTranslation,
    private readonly reading: PageReading,
    private readonly requests: BlockRequests,
    private readonly events: EventPublisher,
  ) {}

  public async execute(): Promise<void> {
    const { kind } = this.page.state();
    const hasPageFailed = kind === "error" && this.page.wantsTranslation();

    if (hasPageFailed) this.reading.showTranslation();
    else if (kind === "error") this.askPassagesAgain();
    else if (kind === "translated") this.reopenLeftOriginal();
    else return;

    this.events.publish(this.page.pullDomainEvents());

    if (hasPageFailed) await this.reading.send();
    else this.requests.schedule();
  }

  private askPassagesAgain(): void {
    this.page.leaveFailedPassages();

    for (const id of this.page.waitingPassages()) this.reading.askPassage(id);
  }

  private reopenLeftOriginal(): void {
    for (const key of this.requests.leftOriginal()) this.requests.reopen(key);

    this.reading.resume();
  }
}
