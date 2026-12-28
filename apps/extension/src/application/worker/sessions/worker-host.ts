import type { TranslateBatchUseCase } from "@lambe/batches/application/use-cases/translate-batch.use-case";
import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { SecretsRepository } from "@lambe/settings/application/ports/secrets-repository";
import type { SettingsReader } from "@lambe/settings/application/ports/settings-repository";
import { isConsented } from "@lambe/settings/domain/consent";
import { type Credential, keyFor } from "@lambe/settings/domain/credential";
import type { Settings } from "@lambe/settings/domain/settings";
import type { ProviderCapacity } from "@lambe/translation/application/ports/provider-capacity";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import { toWorkerConfig, type WorkerConfig } from "../worker-config";

export interface Worker {
  translateBatch: Pick<TranslateBatchUseCase, "execute">;
  capacity: ProviderCapacity;
  warmUp(): Promise<void>;
}

export type BuildWorker = (config: WorkerConfig, apiKey: Option<string>) => Worker;

interface WorkerHostDeps {
  settings: SettingsReader;
  secrets: Pick<SecretsRepository, "credential" | "subscribe">;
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

  public async current(): Promise<Result<Worker, ProviderError>> {
    const { settings, credential } = await this.snapshot();
    const apiKey = keyFor(credential, settings.provider.baseUrl);

    if (!isConsented(settings)) return Result.fail(consentRequired());

    const fingerprint = fingerprintOf(settings, apiKey);
    const built = this.built.filter(({ fingerprint: known }) => known === fingerprint);

    if (built.isSome()) return Result.ok(built.unwrap().worker);

    const worker = this.deps.build(toWorkerConfig(settings), apiKey);

    this.built = Option.some({ fingerprint, worker });

    return Result.ok(worker);
  }

  public concurrency(): Option<number> {
    return this.built.flatMap((built) => built.worker.capacity.concurrency());
  }
}
