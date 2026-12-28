import { Result } from "@lambe/kernel/result";
import { type ProviderError, providerError } from "../../domain/contract/provider-error";

export function unreachable(cause: unknown): ProviderError {
  const detail = cause instanceof Error ? cause.message : String(cause);

  return providerError("PROVIDER_UNREACHABLE", `The translation port failed: ${detail}`);
}

export function settle<T>(
  pending: Promise<Result<T, ProviderError>>,
): Promise<Result<T, ProviderError>> {
  return pending.catch((cause: unknown) => Result.fail(unreachable(cause)));
}
