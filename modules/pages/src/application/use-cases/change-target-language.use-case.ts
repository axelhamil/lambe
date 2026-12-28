import { Result } from "@lambe/kernel/result";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { BlockRequests } from "../sessions/block-requests";
import type { LanguageTriage } from "../sessions/language-triage";
import type { PageBlocks } from "../sessions/page-blocks";
import type { PageSession } from "../sessions/page-session";
import type { PassageReading } from "../sessions/passage-reading";

export interface ChangeTargetLanguageInput {
  target: string;
}

export class ChangeTargetLanguageUseCase {
  public constructor(
    private readonly session: PageSession,
    private readonly triage: LanguageTriage,
    private readonly blocks: PageBlocks,
    private readonly requests: BlockRequests,
    private readonly reading: PassageReading,
  ) {}

  public execute(input: ChangeTargetLanguageInput): Result<void> {
    const target = LanguageCode.create(input.target);

    if (target.isFailure) return Result.fail(target.getError());

    if (target.getValue().value !== this.triage.targetLanguage().value)
      this.translateInto(target.getValue());

    return Result.ok();
  }

  private translateInto(target: LanguageCode): void {
    this.triage.retarget(target);
    this.requests.sortPlain(this.blocks.all());
    this.session.outdate();
    this.reading.pair(this.reading.isPaired(), target);
  }
}
