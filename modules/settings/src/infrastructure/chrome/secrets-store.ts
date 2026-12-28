import { Option } from "@lambe/kernel/option";
import { z } from "zod/mini";
import type { SecretsRepository } from "../../application/ports/secrets-repository";
import { type Credential, keyFor } from "../../domain/credential";
import type { SettingsArea, StorageChanges } from "./settings-store";

const SECRETS_KEY = "lambe:secrets";

export interface SecretsArea extends SettingsArea {
  remove(key: string): Promise<void>;
}

const credentialSchema = z.object({
  apiKey: z.string().check(z.minLength(1)),
  origin: z.string().check(z.minLength(1)),
});

function credentialOf(raw: unknown): Option<Credential> {
  const parsed = credentialSchema.safeParse(raw);

  return parsed.success ? Option.some(parsed.data) : Option.none();
}

export class SecretsStore implements SecretsRepository {
  public constructor(private readonly area: SecretsArea) {}

  public async credential(): Promise<Option<Credential>> {
    try {
      const items = await this.area.get([SECRETS_KEY]);

      return credentialOf(items[SECRETS_KEY]);
    } catch {
      return Option.none();
    }
  }

  public async apiKeyFor(baseUrl: string): Promise<Option<string>> {
    return keyFor(await this.credential(), baseUrl);
  }

  public async setApiKey(apiKey: string, origin: string): Promise<void> {
    await this.area.set({ [SECRETS_KEY]: { apiKey, origin } satisfies Credential });
  }

  public async clear(): Promise<void> {
    await this.area.remove(SECRETS_KEY);
  }

  public subscribe(listener: (credential: Option<Credential>) => void): () => void {
    const onChanged = (changes: StorageChanges): void => {
      if (!Object.hasOwn(changes, SECRETS_KEY)) return;

      listener(credentialOf(changes[SECRETS_KEY]?.newValue));
    };

    this.area.onChanged.addListener(onChanged);

    return () => this.area.onChanged.removeListener(onChanged);
  }
}
