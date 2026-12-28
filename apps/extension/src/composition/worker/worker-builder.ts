import type { TranslationCache } from "@lambe/batches/application/ports/translation-cache";
import { TranslateBatchUseCase } from "@lambe/batches/application/use-cases/translate-batch.use-case";
import { CutStreak } from "@lambe/batches/domain/attempt/cut-streak";
import { DEFAULT_GUIDELINES } from "@lambe/batches/domain/prompt/guidelines";
import { modelProfileOf } from "@lambe/batches/domain/prompt/model-profile";
import { sha256Hasher } from "@lambe/batches/infrastructure/hashing/sha256-hasher";
import { Result } from "@lambe/kernel/result";
import { AdaptiveConcurrencyProvider } from "@lambe/providers/infrastructure/adaptive/adaptive-concurrency-provider";
import type { OllamaConfig } from "@lambe/providers/infrastructure/ollama/ollama-provider";
import { providerFor } from "@lambe/providers/infrastructure/provider-factory";
import type { ModelKeeper } from "@lambe/providers/model-keeper.module";
import type { DebugLog } from "@lambe/translation/application/ports/debug-log";
import type { TranslationProvider } from "@lambe/translation/application/ports/translation-provider";
import { MODEL_KEEP_ALIVE_MS } from "@lambe/translation/domain/contract/model-keep-alive";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { BuildWorker } from "../../application/worker/sessions/worker-host";

export interface WorkerEnv {
  fetch: OllamaConfig["fetch"];
  cache: TranslationCache;
  origin: string;
  now: () => number;
  log: DebugLog;
  keeper: ModelKeeper;
}

function loadingFirst(
  provider: TranslationProvider,
  load: () => Promise<Result<void, ProviderError>>,
): TranslationProvider {
  return {
    id: provider.id,
    model: provider.model,
    memory: provider.memory,
    chat: async (messages, options) => {
      const loaded = await load();

      if (loaded.isFailure && loaded.getError().code === "PROVIDER_TIMEOUT")
        return Result.fail(loaded.getError());

      return provider.chat(messages, options);
    },
  };
}

export function workerBuilder(env: WorkerEnv): BuildWorker {
  return (config, apiKey) => {
    const provider: TranslationProvider = providerFor(config.provider, { ...env, apiKey });
    const load = async (): Promise<Result<void, ProviderError>> => {
      if (provider.memory === undefined) return Result.ok();

      return env.keeper.prepareModel.execute(config.provider, config.contextTokens);
    };
    const adaptive = new AdaptiveConcurrencyProvider(loadingFirst(provider, load), {
      maxConcurrency: config.provider.concurrency,
      forgetAfterIdleMs: MODEL_KEEP_ALIVE_MS,
      now: env.now,
      onStats: (stats) => {
        env.log.debug("Lambë: provider stats", stats);
      },
      onSettled: (answered) => {
        if (provider.memory === undefined) return;

        env.keeper.noteModelUse.execute({
          target: config.provider,
          contextTokens: config.contextTokens,
          answered,
        });
      },
    });
    const translateBatch = new TranslateBatchUseCase({
      provider: adaptive,
      cache: env.cache,
      hasher: sha256Hasher,
      prompt: modelProfileOf(config.provider.model).prompt,
      cuts: new CutStreak(),
      contextTokens: config.contextTokens,
      maxSegmentsPerBatch: config.maxSegmentsPerBatch,
      guidelines: config.guidelines.unwrapOr(DEFAULT_GUIDELINES),
      glossary: config.glossary,
    });

    return {
      translateBatch: {
        execute: (input, options) =>
          env.keeper.runOnModel.execute(config.provider, () =>
            translateBatch.execute(input, options),
          ),
      },
      capacity: adaptive,
      warmUp: async () => {
        await load();
      },
    };
  };
}
