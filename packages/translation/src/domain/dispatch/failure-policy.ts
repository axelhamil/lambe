import type { ProviderError, ProviderErrorCode } from "../contract/provider-error";

const MAX_FAILURES_IN_A_ROW = 3;

const MAX_ATTEMPTS = 2;

const BACKOFF_MS = 1000;

export const LAST_CHANCE_DELAY_MS = 4000;

const MAX_ADVISED_DELAY_MS = 30_000;

const FAILURES_BEFORE_STOP: Record<ProviderErrorCode, number> = {
  PROVIDER_FORBIDDEN_ORIGIN: 1,
  PROVIDER_UNAUTHORIZED: 1,
  PROVIDER_MODEL_MISSING: 1,
  CONSENT_REQUIRED: 1,
  PROVIDER_UNREACHABLE: 2,
  REQUEST_CANCELLED: 2,
  PROVIDER_BAD_RESPONSE: MAX_FAILURES_IN_A_ROW,
  PROVIDER_TIMEOUT: MAX_FAILURES_IN_A_ROW,
  PROVIDER_RATE_LIMITED: MAX_FAILURES_IN_A_ROW,
};

function advisedDelayMs(error: ProviderError): number | undefined {
  const advised = Number(error.params?.retryAfterMs);

  return Number.isFinite(advised) ? advised : undefined;
}

export function isLasting(error: ProviderError): boolean {
  if (FAILURES_BEFORE_STOP[error.code] === 1) return true;

  return (advisedDelayMs(error) ?? 0) > MAX_ADVISED_DELAY_MS;
}

export function shouldStop(streak: ProviderError[]): boolean {
  const last = streak.at(-1);

  if (last === undefined) return false;

  if (isLasting(last) || streak.length >= MAX_FAILURES_IN_A_ROW) return true;

  const alike = streak.filter((error) => error.code === last.code);

  return alike.length >= FAILURES_BEFORE_STOP[last.code];
}

export function endsLastChances(error: ProviderError): boolean {
  return isLasting(error) || error.code === "PROVIDER_UNREACHABLE";
}

export function retryDelayMs(error: ProviderError, failuresInARow: number): number {
  if (error.code === "REQUEST_CANCELLED") return 0;

  return advisedDelayMs(error) ?? BACKOFF_MS * 2 ** Math.max(0, failuresInARow - 1);
}

export function countsAsAttempt(error: ProviderError): boolean {
  return error.code !== "PROVIDER_RATE_LIMITED";
}

export function hasLastChance(attempts: number): boolean {
  return attempts === MAX_ATTEMPTS;
}

export function isExhausted(attempts: number): boolean {
  return attempts >= MAX_ATTEMPTS;
}
