import type { ViewState } from "@lambe/translation/domain/state/view-state";
import type { MessageKey } from "../i18n/t";
import type { UiText } from "../i18n/ui-text";

export type DotStatus = "rest" | "busy" | "on" | "partial" | "error" | "unavailable";

export interface DotState {
  status: DotStatus;
  label: string;
  done: number;
}

const UNAVAILABLE_CODES = new Set([
  "PROVIDER_UNREACHABLE",
  "PROVIDER_MODEL_MISSING",
  "PROVIDER_FORBIDDEN_ORIGIN",
]);

const LABEL = {
  rest: "dot.translate",
  busy: "dot.translating",
  on: "dot.original",
  partial: "dot.partial",
  error: "dot.failed",
  unavailable: "dot.unavailable",
} satisfies Record<DotStatus, MessageKey>;

const ALL_DONE = 100;

function statusOf(state: ViewState): DotStatus {
  switch (state.kind) {
    case "original":
      return "rest";
    case "translating":
      return "busy";
    case "translated":
      return state.untranslated === undefined ? "on" : "partial";
    case "error":
      return UNAVAILABLE_CODES.has(state.error.code) ? "unavailable" : "error";
  }
}

function doneOf(state: ViewState): number {
  if (state.kind !== "translating") return ALL_DONE;

  const { done, total } = state.progress ?? { done: 0, total: 1 };

  return Math.round((done / total) * ALL_DONE);
}

export function dotStateOf(state: ViewState, text: UiText): DotState {
  const status = statusOf(state);
  const counts = state.kind === "translated" && state.untranslated ? [`${state.untranslated}`] : [];

  return { status, label: text.translate(LABEL[status], ...counts), done: doneOf(state) };
}
