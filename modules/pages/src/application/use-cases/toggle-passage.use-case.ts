import type { EventPublisher } from "@lambe/kernel/event-bus";
import { Result } from "@lambe/kernel/result";
import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { PageSurface } from "../ports/page-surface";
import type { PageReading } from "../services/page-reading";
import type { BlockRequests } from "../sessions/block-requests";
import type { PageBlocks } from "../sessions/page-blocks";

export interface TogglePassageInput {
  passageId: string;
}

export interface TogglePassageDeps {
  page: PageTranslation;
  surface: PageSurface;
  blocks: PageBlocks;
  requests: BlockRequests;
  reading: PageReading;
  events: EventPublisher;
}

export class TogglePassageUseCase {
  public constructor(private readonly deps: TogglePassageDeps) {}

  public execute(input: TogglePassageInput): Result<void> {
    const passage = BlockId.create(input.passageId);

    if (passage.isFailure) return Result.fail(passage.getError());

    if (this.deps.blocks.holdsText(input.passageId)) this.toggle(passage.getValue());

    return Result.ok();
  }

  private toggle(id: BlockId): void {
    const { blocks, page } = this.deps;

    if (page.awaitsPassage(id.value) && !page.hasFailed()) this.giveUp(id.value);
    else if (blocks.isTranslated(id.value)) this.flip(id);
    else this.ask(id);
  }

  private giveUp(key: string): void {
    const { page, requests } = this.deps;

    if (page.wantsTranslation()) return;

    page.forgetPassage(key);
    this.publish();
    requests.cancelAlone(key);
  }

  private flip(id: BlockId): void {
    const { page, surface } = this.deps;

    surface.showPassage(id, page.flipPassage(id));
    page.confirmOriginal();
    this.publish();
  }

  private ask(id: BlockId): void {
    const { reading, requests } = this.deps;

    reading.askPassage(id);
    this.publish();
    requests.schedule();
  }

  private publish(): void {
    this.deps.events.publish(this.deps.page.pullDomainEvents());
  }
}
