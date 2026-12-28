import { describe, expect, test } from "bun:test";
import { providerError } from "@lambe/translation/domain/contract/provider-error";
import type { ViewState } from "@lambe/translation/domain/state/view-state";
import { fakeUiText } from "../i18n/testing/fake-ui-text";
import { dotStateOf } from "./dot-state";

const failed = (code: "PROVIDER_BAD_RESPONSE" | "PROVIDER_MODEL_MISSING"): ViewState => ({
  kind: "error",
  error: providerError(code, "Failed."),
});

describe("dot state", () => {
  test("each_state_has_its_own_status_and_name", () => {
    const states: ViewState[] = [
      { kind: "original" },
      { kind: "translating" },
      { kind: "translating", progress: { done: 1, total: 4 } },
      { kind: "translated" },
      { kind: "translated", untranslated: 3 },
      failed("PROVIDER_BAD_RESPONSE"),
      failed("PROVIDER_MODEL_MISSING"),
    ];

    expect(states.map((state) => dotStateOf(state, fakeUiText))).toEqual([
      { status: "rest", label: "<dot.translate>", done: 100 },
      { status: "busy", label: "<dot.translating>", done: 0 },
      { status: "busy", label: "<dot.translating>", done: 25 },
      { status: "on", label: "<dot.original>", done: 100 },
      { status: "partial", label: "<dot.partial 3>", done: 100 },
      { status: "error", label: "<dot.failed>", done: 100 },
      { status: "unavailable", label: "<dot.unavailable>", done: 100 },
    ]);
  });
});
