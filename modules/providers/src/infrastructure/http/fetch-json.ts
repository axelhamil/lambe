import { Result } from "@lambe/kernel/result";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import type { z } from "zod/mini";
import {
  abortable,
  isAbort,
  type ProviderRequest,
  reasonOf,
  send,
  transportError,
  withDeadline,
} from "./provider-request";

interface JsonRequest<T> extends ProviderRequest {
  schema: z.ZodMiniType<T>;
}

export function probeAccess(request: ProviderRequest): Promise<Result<void, ProviderError>> {
  const { fetch, url, init, failures } = request;

  return withDeadline(request.timeoutMs, request.signal, async (_idle, signal) => {
    try {
      const response = await fetch(url, { ...init, signal });
      const refused = failures.refused(response.status);

      if (refused) return Result.fail(refused);

      return Result.ok();
    } catch (error) {
      return Result.fail(transportError(failures, error));
    }
  });
}

export function fetchJson<T>(request: JsonRequest<T>): Promise<Result<T, ProviderError>> {
  const { failures, schema } = request;
  const badResponse = (detail: string) =>
    providerError("PROVIDER_BAD_RESPONSE", `${failures.name} sent ${detail}.`);

  return withDeadline(request.timeoutMs, request.signal, async (_idle, signal) => {
    const sent = await send(request, signal, "list");

    if (sent.isFailure) return Result.fail(sent.getError());

    try {
      const parsed = schema.safeParse(await abortable(sent.getValue().json(), signal));

      if (parsed.success) return Result.ok(parsed.data);

      return Result.fail(badResponse("a model list in an unknown shape"));
    } catch (error) {
      if (isAbort(error)) return Result.fail(failures.timeout());

      return Result.fail(badResponse(`an unreadable model list: ${reasonOf(error)}`));
    }
  });
}
