import type { ViewState } from "@lambe/translation/application/view-state";
import type { UiText } from "../i18n/ui-text";

export type BubbleStatus = "rest" | "busy" | "on" | "partial" | "error" | "unavailable";

const UNAVAILABLE_CODES = new Set([
  "PROVIDER_UNREACHABLE",
  "PROVIDER_MODEL_MISSING",
  "PROVIDER_FORBIDDEN_ORIGIN",
]);

export interface BubbleState {
  status: BubbleStatus;
  label: string;
}

export function bubbleStateOf(state: ViewState, text: UiText): BubbleState {
  switch (state.kind) {
    case "original":
      return { status: "rest", label: text.translate("bubble.translate") };
    case "translating":
      return { status: "busy", label: text.translate("bubble.translating") };
    case "translated":
      return state.untranslated === undefined
        ? { status: "on", label: text.translate("bubble.original") }
        : {
            status: "partial",
            label: text.translate("bubble.partial", `${state.untranslated}`),
          };
    case "error":
      return UNAVAILABLE_CODES.has(state.error.code)
        ? { status: "unavailable", label: text.translate("bubble.unavailable") }
        : { status: "error", label: text.translate("bubble.failed") };
  }
}
