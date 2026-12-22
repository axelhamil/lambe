import { describe, expect, test } from "bun:test";
import type { ViewState } from "@lambe/translation/application/view-state";
import { providerError } from "@lambe/translation/domain/provider/provider-error";
import { fakeUiText } from "../i18n/testing/fake-ui-text";
import { bubbleStateOf } from "./bubble-state";

const failed = (code: "PROVIDER_BAD_RESPONSE" | "PROVIDER_MODEL_MISSING"): ViewState => ({
  kind: "error",
  error: providerError(code, "Failed."),
});

describe("bubble state", () => {
  test("each_state_has_its_own_status_and_name", () => {
    const states: ViewState[] = [
      { kind: "original" },
      { kind: "translating" },
      { kind: "translated" },
      { kind: "translated", untranslated: 3 },
      failed("PROVIDER_BAD_RESPONSE"),
      failed("PROVIDER_MODEL_MISSING"),
    ];

    expect(states.map((state) => bubbleStateOf(state, fakeUiText))).toEqual([
      { status: "rest", label: "<bubble.translate>" },
      { status: "busy", label: "<bubble.translating>" },
      { status: "on", label: "<bubble.original>" },
      { status: "partial", label: "<bubble.partial 3>" },
      { status: "error", label: "<bubble.failed>" },
      { status: "unavailable", label: "<bubble.unavailable>" },
    ]);
  });
});
