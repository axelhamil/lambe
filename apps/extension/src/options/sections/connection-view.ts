import type { ConnectionReport } from "@lambe/providers/application/services/connection-check";
import type { TestedConnection } from "@lambe/providers/application/use-cases/test-connection.use-case";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import { type FixGuide, ollamaOriginsFix } from "../ollama-fix";

export type RepliesCheck = "checking" | "oneByOne";

export type ConnectionView =
  | ({ kind: "ok"; replies?: RepliesCheck } & ConnectionReport)
  | { kind: "error"; error: ProviderError; fix: FixGuide[] }
  | { kind: "denied"; origin: string };

export function connectionViewOf(
  tested: TestedConnection,
  extensionOrigin: string,
): ConnectionView {
  return tested.match<ConnectionView>({
    ok: (report) => ({ kind: "ok", ...report }),
    fail: (error) => {
      if (error.code === "ORIGIN_DENIED") return { kind: "denied", origin: error.origin };

      const isForbidden = error.code === "PROVIDER_FORBIDDEN_ORIGIN";

      return { kind: "error", error, fix: isForbidden ? ollamaOriginsFix(extensionOrigin) : [] };
    },
  });
}
