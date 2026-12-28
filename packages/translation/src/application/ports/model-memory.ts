import type { Option } from "@lambe/kernel/option";
import type { Result } from "@lambe/kernel/result";
import type { ProviderError } from "../../domain/contract/provider-error";

export interface LoadedModel {
  expiresAt: number;
  contextTokens: Option<number>;
}

export interface ModelMemory {
  loadedModel(): Promise<Result<Option<LoadedModel>, ProviderError>>;
  keepLoadedFor(ms: number, contextTokens: number): Promise<Result<void, ProviderError>>;
}
