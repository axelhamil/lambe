import { Result } from "@lambe/kernel/result";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { CaptionSession } from "../sessions/caption-session";

export interface TargetLanguageError {
  code: "TARGET_LANGUAGE_INVALID";
  message: string;
}

export class ChangeTargetLanguageUseCase {
  public constructor(private readonly session: CaptionSession) {}

  public execute(input: { target: string }): Result<void, TargetLanguageError> {
    const target = LanguageCode.create(input.target);

    if (target.isFailure)
      return Result.fail({ code: "TARGET_LANGUAGE_INVALID", message: target.getError() });

    this.translateInto(target.getValue());

    return Result.ok();
  }

  private translateInto(target: LanguageCode): void {
    const { translation } = this.session;

    if (translation.isInto(target)) return;

    const track = translation.current();

    translation.retarget(target);

    if (track.isSome()) this.session.startTrack(track.unwrap().source);
  }
}
