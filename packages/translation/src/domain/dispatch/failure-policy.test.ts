import { describe, expect, test } from "bun:test";
import { type ProviderErrorCode, providerError } from "../contract/provider-error";
import { shouldStop } from "./failure-policy";

const streak = (...codes: ProviderErrorCode[]) => codes.map((code) => providerError(code, code));

describe("shouldStop", () => {
  test("a_lasting_failure_stops_at_once", () => {
    const lasting: ProviderErrorCode[] = [
      "PROVIDER_FORBIDDEN_ORIGIN",
      "PROVIDER_UNAUTHORIZED",
      "PROVIDER_MODEL_MISSING",
      "CONSENT_REQUIRED",
    ];

    expect(lasting.every((code) => shouldStop(streak(code)))).toBe(true);
  });

  test("an_unreachable_server_stops_after_one_retry", () => {
    expect(shouldStop(streak("PROVIDER_UNREACHABLE"))).toBe(false);
    expect(shouldStop(streak("PROVIDER_BAD_RESPONSE", "PROVIDER_UNREACHABLE"))).toBe(false);
    expect(shouldStop(streak("PROVIDER_UNREACHABLE", "PROVIDER_UNREACHABLE"))).toBe(true);
  });

  test("a_rate_limit_longer_than_thirty_seconds_stops_at_once", () => {
    const limited = (retryAfterMs: string) =>
      providerError("PROVIDER_RATE_LIMITED", "Slow down.", { retryAfterMs });

    expect(shouldStop([limited("30000")])).toBe(false);
    expect(shouldStop([limited("30001")])).toBe(true);
  });
});
