import { Result } from "@lambe/kernel/result";
import type { ViewStateStore } from "@lambe/translation/application/view-state";
import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { BlockRequests } from "../sessions/block-requests";
import type { PageBlocks } from "../sessions/page-blocks";
import type { PageSession } from "../sessions/page-session";
import type { PassageReading } from "../sessions/passage-reading";

export interface TogglePassageInput {
  passageId: string;
}

export class TogglePassageUseCase {
  public constructor(
    private readonly session: PageSession,
    private readonly views: ViewStateStore,
    private readonly blocks: PageBlocks,
    private readonly reading: PassageReading,
    private readonly requests: BlockRequests,
  ) {}

  public execute(input: TogglePassageInput): Result<void> {
    const passage = BlockId.create(input.passageId);

    if (passage.isFailure) return Result.fail(passage.getError());

    if (this.blocks.holdsText(input.passageId)) this.toggle(passage.getValue());

    return Result.ok();
  }

  private toggle(id: BlockId): void {
    const isWaiting = this.reading.isAsked(id.value) && this.views.current().kind !== "error";

    if (isWaiting) this.giveUp(id.value);
    else if (this.blocks.isTranslated(id.value)) this.flip(id);
    else this.session.askPassage(id);
  }

  private giveUp(key: string): void {
    if (this.reading.isPageTranslated()) return;

    this.reading.forget(key);
    this.requests.cancelAlone(key);
  }

  private flip(id: BlockId): void {
    this.reading.flip(id);

    if (this.views.current().kind === "original" && !this.reading.holdsTranslation())
      this.views.set({ kind: "original" });
  }
}
