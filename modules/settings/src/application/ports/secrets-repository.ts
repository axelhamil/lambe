import type { Option } from "@lambe/kernel/option";
import type { Credential } from "../../domain/credential";

export interface SecretsRepository {
  credential(): Promise<Option<Credential>>;
  setApiKey(apiKey: string, origin: string): Promise<void>;
  clear(): Promise<void>;
  subscribe(listener: (credential: Option<Credential>) => void): () => void;
}
