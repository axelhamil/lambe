import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import { hasSurroundings } from "@lambe/translation/domain/contract/surroundings";
import {
  type BatchAnswer,
  cutAnswer,
  deliversSome,
  type PieceReadings,
  tooLong,
  withoutPieces,
} from "../../domain/answer/batch-answer";
import {
  type Attempt,
  doubtfulPieces,
  longerAttempt,
  sameAttemptOn,
  smallerAttempts,
  sortedReadings,
  wasCutAlone,
} from "../../domain/attempt/attempt";
import type { CutStreak } from "../../domain/attempt/cut-streak";
import type { Piece } from "../../domain/piece/piece";
import { type BatchScope, withoutSurroundings } from "./batch-scope";
import type { TranslationModel } from "./translation-model";

type Translated = Promise<Result<void, ProviderError>>;

export class AttemptRunner {
  public constructor(
    private readonly model: TranslationModel,
    private readonly cuts: CutStreak,
  ) {}

  public async translate(planned: Attempt, scope: BatchScope): Translated {
    const pending = planned.pieces.filter(({ group }) => !scope.assembly.isSettled(group));

    if (pending.length === 0) return Result.ok();

    const attempt = { ...planned, pieces: pending };
    const answered = await this.ask(attempt, scope);

    if (answered.isFailure) return Result.fail(answered.getError());

    const answer = answered.getValue();
    const mayLeak = hasSurroundings(scope.request.surroundings);
    const doubtful = mayLeak ? doubtfulPieces(attempt, answer) : [];

    if (doubtful.length > 0) return this.askWithoutSurroundings(attempt, answer, doubtful, scope);
    if (wasCutAlone(attempt, answer)) return this.afterLoneCut(attempt, answer, scope);

    return this.keepAndRetry(attempt, answer, scope);
  }

  public async ask(
    attempt: Attempt,
    scope: BatchScope,
  ): Promise<Result<BatchAnswer, ProviderError>> {
    const answered = await this.model.ask(attempt, scope);

    if (answered.isSuccess && deliversSome(answered.getValue())) this.cuts.delivered();

    return answered;
  }

  private async askWithoutSurroundings(
    attempt: Attempt,
    answer: BatchAnswer,
    doubtful: Piece[],
    scope: BatchScope,
  ): Translated {
    const others = await this.keepAndRetry(attempt, withoutPieces(answer, doubtful), scope);

    if (others.isFailure) return others;

    return this.translate(sameAttemptOn(doubtful, attempt), withoutSurroundings(scope));
  }

  private async afterLoneCut(attempt: Attempt, answer: BatchAnswer, scope: BatchScope): Translated {
    const longer = this.cuts.allowsLargerTry()
      ? longerAttempt(attempt, scope.limits)
      : Option.none<Attempt>();

    if (longer.isSome()) return this.tryLonger(longer.unwrap(), scope);

    this.cuts.cutAlone();

    return this.keepAndRetry(attempt, answer, scope);
  }

  private async tryLonger(attempt: Attempt, scope: BatchScope): Translated {
    const answered = await this.ask(attempt, scope);

    if (answered.isFailure && answered.getError().code !== "PROVIDER_BAD_RESPONSE")
      return Result.fail(answered.getError());

    const answer = answered.unwrapOr(cutAnswer(attempt.pieces));

    if (answer.isCut) this.cuts.cutAlone();

    for (const [piece, reading] of answer.readings) scope.assembly.receive(piece, reading);

    return Result.ok();
  }

  private async keepAndRetry(attempt: Attempt, answer: BatchAnswer, scope: BatchScope): Translated {
    const { final, failed } = sortedReadings(attempt, this.readingsToKeep(answer));

    for (const [piece, reading] of final) scope.assembly.receive(piece, reading);

    for (const smaller of smallerAttempts(attempt, failed)) {
      const translated = await this.translate(smaller, scope);

      if (translated.isFailure) return translated;
    }

    return Result.ok();
  }

  private readingsToKeep({ readings, isCut }: BatchAnswer): PieceReadings {
    if (!isCut || this.cuts.allowsSmallerParts()) return readings;

    return tooLong([...readings.keys()]);
  }
}
