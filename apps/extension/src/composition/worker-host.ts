import { BatchTranslationService } from "@lambe/batches/application/batch-translation.service";
import type { TranslationCache } from "@lambe/batches/application/ports/translation-cache";
import { DEFAULT_GUIDELINES } from "@lambe/batches/domain/prompt/guidelines";
import { modelProfileOf } from "@lambe/batches/domain/prompt/model-profile";
import { sha256Hasher } from "@lambe/batches/infrastructure/hashing/sha256-hasher";
import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { ModelKeeper } from "@lambe/providers/application/services/model-keeper";
import { AdaptiveConcurrencyProvider } from "@lambe/providers/infrastructure/adaptive/adaptive-concurrency-provider";
import type { OllamaConfig } from "@lambe/providers/infrastructure/ollama/ollama-provider";
import { providerFor } from "@lambe/providers/infrastructure/provider-factory";
import { isConsented } from "@lambe/settings/domain/consent";
import { type Credential, keyFor } from "@lambe/settings/domain/credential";
import type { Settings } from "@lambe/settings/domain/settings";
import type { SecretsStore } from "@lambe/settings/infrastructure/chrome/secrets-store";
import type { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import type { BatchTranslator } from "@lambe/translation/application/ports/batch-translator";
import type { DebugLog } from "@lambe/translation/application/ports/debug-log";
import { MODEL_KEEP_ALIVE_MS } from "@lambe/translation/application/ports/model-memory";
import type { ProviderCapacity } from "@lambe/translation/application/ports/provider-capacity";
import type { TranslationProvider } from "@lambe/translation/application/ports/translation-provider";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import { toWorkerConfig, type WorkerConfig } from "../application/worker/worker-config";

export interface Worker {
  service: BatchTranslator;
  capacity: ProviderCapacity;
  warmUp(): Promise<void>;
}

export type BuildWorker = (config: WorkerConfig, apiKey: Option<string>) => Worker;

export interface WorkerEnv {
  fetch: OllamaConfig["fetch"];
  cache: TranslationCache;
  origin: string;
  now: () => number;
  log: DebugLog;
  keeper: ModelKeeper;
}

interface WorkerHostDeps {
  settings: SettingsStore;
  secrets: SecretsStore;
  build: BuildWorker;
}

interface Snapshot {
  settings: Settings;
  credential: Option<Credential>;
}

interface BuiltWorker {
  fingerprint: string;
  worker: Worker;
}

function consentRequired(): ProviderError {
  return providerError(
    "CONSENT_REQUIRED",
    "Translation is refused until the user accepts the data disclosure in the settings.",
  );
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

function fingerprintOf(settings: Settings, apiKey: Option<string>): string {
  return JSON.stringify([
    settings.provider,
    settings.prompt,
    settings.glossary,
    settings.debug,
    apiKey.toUndefined() ?? null,
  ]);
}

export class WorkerHost implements ProviderCapacity {
  private built: Option<BuiltWorker> = Option.none();

  private loaded: Option<Promise<Snapshot>> = Option.none();

  public constructor(private readonly deps: WorkerHostDeps) {}

  private snapshot(): Promise<Snapshot> {
    if (this.loaded.isSome()) return this.loaded.unwrap();

    this.deps.settings.subscribe(({ settings }) => this.patch({ settings }));
    this.deps.secrets.subscribe((credential) => this.patch({ credential }));

    const loading = Promise.all([this.deps.settings.load(), this.deps.secrets.credential()]).then(
      ([{ settings }, credential]) => ({ settings, credential }),
    );

    this.loaded = Option.some(loading);

    return loading;
  }

  private patch(change: Partial<Snapshot>): void {
    this.loaded = this.loaded.map((loading) =>
      loading.then((snapshot) => ({ ...snapshot, ...change })),
    );
  }

  public async service(): Promise<Result<BatchTranslator, ProviderError>> {
    return (await this.worker()).map(({ service }) => service);
  }

  public async warmUp(): Promise<void> {
    const worker = await this.worker();

    if (worker.isSuccess) await worker.getValue().warmUp();
  }

  private async worker(): Promise<Result<Worker, ProviderError>> {
    const { settings, credential } = await this.snapshot();
    const apiKey = keyFor(credential, settings.provider.baseUrl);

    if (!isConsented(settings)) return Result.fail(consentRequired());

    const fingerprint = fingerprintOf(settings, apiKey);
    const current = this.built.filter((built) => built.fingerprint === fingerprint);

    if (current.isSome()) return Result.ok(current.unwrap().worker);

    const worker = this.deps.build(toWorkerConfig(settings), apiKey);

    this.built = Option.some({ fingerprint, worker });

    return Result.ok(worker);
  }

  public concurrency(): Option<number> {
    return this.built.flatMap((built) => built.worker.capacity.concurrency());
  }
}
