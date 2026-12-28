import { Result } from "@lambe/kernel/result";
import type { BatchTranslateOptions } from "@lambe/translation/application/ports/batch-translator";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { Worker, WorkerHost } from "../sessions/worker-host";

export type TranslateWith<Answer> = (
  payload: unknown,
  translateBatch: Worker["translateBatch"],
  options: BatchTranslateOptions,
) => Promise<Answer>;

export class AnswerBatchUseCase<Answer> {
  public constructor(
    private readonly host: WorkerHost,
    private readonly translateWith: TranslateWith<Answer>,
  ) {}

  public async execute(
    payload: unknown,
    options: BatchTranslateOptions = {},
  ): Promise<Result<Answer, ProviderError>> {
    const worker = await this.host.current();

    if (worker.isFailure) return Result.fail(worker.getError());

    return Result.ok(await this.translateWith(payload, worker.getValue().translateBatch, options));
  }
}
