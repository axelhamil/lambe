import type { PageBlocks } from "../sessions/page-blocks";
import type { PageOpening } from "../sessions/page-opening";
import type { PageSession } from "../sessions/page-session";
import type { PageVisits } from "../sessions/page-visits";

export class RetranslatePageUseCase {
  public constructor(
    private readonly session: PageSession,
    private readonly visits: PageVisits,
    private readonly opening: PageOpening,
    private readonly blocks: PageBlocks,
  ) {}

  public async execute(): Promise<void> {
    if (!this.visits.hasBegun()) {
      this.opening.refreshFirstScan();

      return this.session.start();
    }

    this.blocks.refreshAll();
    this.session.restart();
  }
}
