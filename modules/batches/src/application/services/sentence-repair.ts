import { Result } from "@lambe/kernel/result";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { repairAttempt } from "../../domain/attempt/attempt";
import { batchesOf } from "../../domain/piece/piece";
import { OpenRepairs, questionsOf, type RepairAnswers } from "../../domain/repair/open-repairs";
import { type Question, questionPiece, repairedResult } from "../../domain/repair/piece-repair";
import { withKnownTags } from "../../domain/repair/stray-marks";
import type { AttemptRunner } from "./attempt-runner";
import type { BatchScope } from "./batch-scope";

export class SentenceRepair {
  public constructor(private readonly attempts: AttemptRunner) {}

  public async repairAll(scope: BatchScope): Promise<Result<void, ProviderError>> {
    const repairs = new OpenRepairs(scope.assembly.takeRepairs());
    const mended = await this.mend(repairs, scope);

    if (mended.isFailure) return mended;

    for (const { piece, reading } of repairs.all())
      scope.assembly.record(piece, repairedResult(reading));

    return Result.ok();
  }

  private async mend(
    repairs: OpenRepairs,
    scope: BatchScope,
  ): Promise<Result<void, ProviderError>> {
    for (;;) {
      const round = repairs.nextRound();
      const questions = questionsOf(round);

      if (questions.length === 0) return Result.ok();

      const answers = await this.ask(questions, scope);

      if (answers.isFailure) return Result.fail(answers.getError());

      repairs.learn(round, answers.getValue());
    }
  }

  private async ask(
    questions: Question[],
    scope: BatchScope,
  ): Promise<Result<RepairAnswers, ProviderError>> {
    const asked = new Map(questions.map((question) => [questionPiece(question), question]));
    const answers = new Map<Question, InlineNode[]>();

    for (const pieces of batchesOf([...asked.keys()], scope.limits)) {
      const answered = await this.attempts.ask(repairAttempt(pieces), scope);

      if (answered.isFailure) return Result.fail(answered.getError());

      for (const [piece, reading] of answered.getValue().readings) {
        const question = asked.get(piece);

        if (question !== undefined && reading.isSuccess)
          answers.set(question, withKnownTags(question.nodes, reading.getValue().written));
      }
    }

    return Result.ok(answers);
  }
}
