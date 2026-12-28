import { Result } from "@lambe/kernel/result";
import {
  type ProviderError,
  providerError,
  requestCancelled,
} from "@lambe/translation/domain/contract/provider-error";
import { z } from "zod/mini";

export type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface ProviderFailures {
  readonly name: string;
  refused(status: number): ProviderError | undefined;
  modelMissing(): ProviderError;
  unreachable(reason: string): ProviderError;
  timeout(): ProviderError;
}

export interface ProviderRequest {
  fetch: FetchFn;
  url: string;
  init: RequestInit;
  timeoutMs: number;
  signal?: AbortSignal;
  failures: ProviderFailures;
}

export interface IdleTimer {
  reset(): void;
  clear(): void;
}

type Operation = "chat" | "list";

function idleTimer(timeoutMs: number, onIdle: () => void): IdleTimer {
  let timer = setTimeout(onIdle, timeoutMs);

  return {
    reset() {
      clearTimeout(timer);
      timer = setTimeout(onIdle, timeoutMs);
    },
    clear() {
      clearTimeout(timer);
    },
  };
}

export function abortable<T>(pending: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);

  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason);

    signal.addEventListener("abort", onAbort, { once: true });
    pending.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

const errorNameSchema = z.object({ name: z.enum(["AbortError", "TimeoutError"]) });

export const isAbort = (error: unknown): boolean => errorNameSchema.safeParse(error).success;

export const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export function transportError(failures: ProviderFailures, error: unknown): ProviderError {
  if (isAbort(error)) return failures.timeout();

  return failures.unreachable(reasonOf(error));
}

function retryAfterMs(header: string | null, now: number): number | undefined {
  if (header === null || header.trim() === "") return undefined;

  const seconds = Number(header);

  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);

  const date = Date.parse(header);

  return Number.isNaN(date) ? undefined : Math.max(0, date - now);
}

function rateLimited(failures: ProviderFailures, headers: Headers): ProviderError {
  const message = `${failures.name} is limiting requests (HTTP 429).`;
  const delay = retryAfterMs(headers.get("retry-after"), Date.now());

  if (delay === undefined) return providerError("PROVIDER_RATE_LIMITED", message);

  return providerError("PROVIDER_RATE_LIMITED", message, { retryAfterMs: String(delay) });
}

function statusError(
  failures: ProviderFailures,
  { status, headers }: Response,
  operation: Operation,
): ProviderError | undefined {
  const refused = failures.refused(status);

  if (refused) return refused;

  if (status === 429) return rateLimited(failures, headers);

  if (status === 404 && operation === "chat") return failures.modelMissing();

  if (status >= 200 && status < 300) return undefined;

  return providerError("PROVIDER_BAD_RESPONSE", `${failures.name} answered with HTTP ${status}.`, {
    status: String(status),
  });
}

export async function withDeadline<T>(
  timeoutMs: number,
  signal: AbortSignal | undefined,
  run: (idle: IdleTimer, signal: AbortSignal) => Promise<Result<T, ProviderError>>,
): Promise<Result<T, ProviderError>> {
  if (signal?.aborted) return Result.fail(requestCancelled());

  const controller = new AbortController();
  const idle = idleTimer(timeoutMs, () => controller.abort());
  const cancel = () => controller.abort();

  signal?.addEventListener("abort", cancel, { once: true });

  try {
    const result = await run(idle, controller.signal);

    if (result.isFailure && signal?.aborted) return Result.fail(requestCancelled());

    return result;
  } finally {
    idle.clear();
    signal?.removeEventListener("abort", cancel);
  }
}

export async function send(
  request: ProviderRequest,
  signal: AbortSignal,
  operation: Operation,
): Promise<Result<Response, ProviderError>> {
  const { fetch, url, init, failures } = request;

  try {
    const response = await fetch(url, { ...init, signal });
    const refused = statusError(failures, response, operation);

    if (refused) return Result.fail(refused);

    return Result.ok(response);
  } catch (error) {
    return Result.fail(transportError(failures, error));
  }
}
