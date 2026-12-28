import {
  TRANSLATE_PORT_NAME,
  type TranslateBatchResponse,
} from "@lambe/batches/infrastructure/messaging/translate-batch.contract";
import {
  respondToTranslateBatch,
  serveTranslatePort,
  unexpectedFailure,
} from "@lambe/batches/infrastructure/messaging/translate-batch.handler";
import type { BatchTranslateOptions } from "@lambe/translation/application/ports/batch-translator";
import type { WorkerHost } from "../../application/worker/sessions/worker-host";
import { AnswerBatchUseCase } from "../../application/worker/use-cases/answer-batch.use-case";
import type { WorkerEnv } from "./worker-builder";

type AnswerBatch = (
  payload: unknown,
  options: BatchTranslateOptions,
) => Promise<TranslateBatchResponse>;

function batchAnswerer(host: WorkerHost): AnswerBatch {
  const answerBatch = new AnswerBatchUseCase(host, respondToTranslateBatch);

  return async (payload, options) => {
    try {
      const answered = await answerBatch.execute(payload, options);

      return answered.match<TranslateBatchResponse>({
        ok: (response) => response,
        fail: (error) => ({ ok: false, error }),
      });
    } catch (cause) {
      return unexpectedFailure(cause);
    }
  };
}

export function serveTranslations({ keeper }: WorkerEnv, host: WorkerHost): void {
  const answer = batchAnswerer(host);

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== TRANSLATE_PORT_NAME) return;

    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
    });
    serveTranslatePort(port, answer, host);
    keeper.followTab(port);
  });
}
