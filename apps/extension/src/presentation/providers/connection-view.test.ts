import { describe, expect, test } from "bun:test";
import { Result } from "@lambe/kernel/result";
import { providerError } from "@lambe/translation/domain/contract/provider-error";
import { connectionViewOf } from "./connection-view";

const ORIGIN = "chrome-extension://lambeextensionid";

describe("connection view", () => {
  test("forbidden_origin_returns_fixes_for_the_three_systems_with_the_runtime_id", () => {
    const refused = providerError("PROVIDER_FORBIDDEN_ORIGIN", "Refused.");

    const view = connectionViewOf(Result.fail(refused), ORIGIN);

    if (view.kind !== "error") throw new Error(`expected an error, got ${view.kind}`);

    const copyable = view.fix.map(({ os, steps }) => ({
      os,
      texts: steps.flatMap((step) =>
        step.kind === "command" ? [step.text] : step.line.map((line) => [line]).unwrapOr([]),
      ),
    }));

    expect(copyable.map(({ os }) => os)).toEqual(["linux", "macos", "windows"]);
    expect(copyable.every(({ texts }) => texts.some((text) => text.includes(ORIGIN)))).toBe(true);
    expect(copyable[0]?.texts).toContain(`Environment="OLLAMA_ORIGINS=${ORIGIN}"`);
  });

  test("another_failure_offers_no_fix", () => {
    const unreachable = providerError("PROVIDER_UNREACHABLE", "Down.");

    expect(connectionViewOf(Result.fail(unreachable), ORIGIN)).toMatchObject({ fix: [] });
  });
});
