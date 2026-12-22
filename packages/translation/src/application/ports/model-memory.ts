import type { Option } from "@lambe/kernel/option";
import type { Result } from "@lambe/kernel/result";
import type { ProviderError } from "../../domain/provider/provider-error";

export const MODEL_KEEP_ALIVE_MS = 5 * 60_000;

export interface LoadedModel {
  expiresAt: number;
  contextTokens: Option<number>;
}

export interface ModelMemory {
  loadedModel(): Promise<Result<Option<LoadedModel>, ProviderError>>;
  keepLoadedFor(ms: number, contextTokens: number): Promise<Result<void, ProviderError>>;
}
