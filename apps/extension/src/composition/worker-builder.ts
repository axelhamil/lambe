import { BatchTranslationService } from "@lambe/batches/application/batch-translation.service";
import type { TranslationCache } from "@lambe/batches/application/ports/translation-cache";
import { DEFAULT_GUIDELINES } from "@lambe/batches/domain/prompt/guidelines";
import { modelProfileOf } from "@lambe/batches/domain/prompt/model-profile";
import { sha256Hasher } from "@lambe/batches/infrastructure/hashing/sha256-hasher";
import { Result } from "@lambe/kernel/result";
import type { ModelKeeper } from "@lambe/providers/application/services/model-keeper";
import { AdaptiveConcurrencyProvider } from "@lambe/providers/infrastructure/adaptive/adaptive-concurrency-provider";
import type { OllamaConfig } from "@lambe/providers/infrastructure/ollama/ollama-provider";
import { providerFor } from "@lambe/providers/infrastructure/provider-factory";
import type { DebugLog } from "@lambe/translation/application/ports/debug-log";
import { MODEL_KEEP_ALIVE_MS } from "@lambe/translation/application/ports/model-memory";
import type { TranslationProvider } from "@lambe/translation/application/ports/translation-provider";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { BuildWorker } from "../application/worker/sessions/worker-host";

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

      return env.keeper.prepare(config.provider, config.contextTokens);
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

        env.keeper.used(config.provider, config.contextTokens, answered);
      },
    });
    const service = new BatchTranslationService({
      provider: adaptive,
      cache: env.cache,
      hasher: sha256Hasher,
      prompt: modelProfileOf(config.provider.model).prompt,
      contextTokens: config.contextTokens,
      maxSegmentsPerBatch: config.maxSegmentsPerBatch,
      guidelines: config.guidelines.unwrapOr(DEFAULT_GUIDELINES),
      glossary: config.glossary,
    });

    return {
      service: {
        translate: (request, options) =>
          env.keeper.during(config.provider, () => service.translate(request, options)),
      },
      capacity: adaptive,
      warmUp: async () => {
        await load();
      },
    };
  };
}
