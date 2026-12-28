import type { ViewStateStore } from "@lambe/translation/application/view-state";
import type { BlockRequests } from "../sessions/block-requests";
import type { PageBlocks } from "../sessions/page-blocks";
import type { PageSession } from "../sessions/page-session";
import type { PassageReading } from "../sessions/passage-reading";

export class RetryPageTranslationUseCase {
  public constructor(
    private readonly session: PageSession,
    private readonly views: ViewStateStore,
    private readonly blocks: PageBlocks,
    private readonly reading: PassageReading,
    private readonly requests: BlockRequests,
  ) {}

  public async execute(): Promise<void> {
    const { kind } = this.views.current();

    if (kind === "translated") return this.retryLeftOriginal();

    if (kind !== "error") return;

    if (this.reading.isPageTranslated()) return this.session.showTranslation();

    this.retryPassages();
  }

  private retryLeftOriginal(): void {
    for (const key of this.blocks.leftOriginal()) this.requests.reopen(key);

    this.session.resume();
  }

  private retryPassages(): void {
    const waiting = this.reading.waiting();

    this.views.set({ kind: "original" });

    for (const id of waiting) this.session.askPassage(id);
  }
}
