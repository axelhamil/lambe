import type { EventPublisher } from "@lambe/kernel/event-bus";
import { Result } from "@lambe/kernel/result";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { PageSurface } from "../ports/page-surface";
import type { BlockRequests } from "../sessions/block-requests";
import type { PageBlocks } from "../sessions/page-blocks";

export interface ChangeTargetLanguageInput {
  target: string;
}

export class ChangeTargetLanguageUseCase {
  public constructor(
    private readonly page: PageTranslation,
    private readonly surface: PageSurface,
    private readonly blocks: PageBlocks,
    private readonly requests: BlockRequests,
    private readonly events: EventPublisher,
  ) {}

  public execute(input: ChangeTargetLanguageInput): Result<void> {
    const target = LanguageCode.create(input.target);

    if (target.isFailure) return Result.fail(target.getError());

    if (!this.page.changeTarget(target.getValue())) return Result.ok();

    this.requests.sortPlain(this.blocks.all());
    this.events.publish(this.page.pullDomainEvents());
    this.surface.pair(this.page.pairedLanguage());

    return Result.ok();
  }
}
