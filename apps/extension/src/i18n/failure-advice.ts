import { Option } from "@lambe/kernel/option";
import type { ViewState } from "@lambe/translation/application/view-state";
import type { MessageKey } from "./t";
import type { UiText } from "./ui-text";

export type FailureAction = "retry" | "settings";

type Failure = Extract<ViewState, { kind: "error" }>["error"];

export interface FailureAdvice {
  message: string;
  action: Option<{ kind: FailureAction; label: string }>;
}

const retry = Option.some<FailureAction>("retry");
const settings = Option.some<FailureAction>("settings");

export const FAILURE_ACTIONS: Record<Failure["code"], Option<FailureAction>> = {
  PROVIDER_UNREACHABLE: retry,
  PROVIDER_BAD_RESPONSE: retry,
  PROVIDER_RATE_LIMITED: retry,
  PROVIDER_TIMEOUT: retry,
  REQUEST_CANCELLED: retry,
  CAPTIONS_REFUSED: retry,
  CAPTIONS_RATE_LIMITED: retry,
  PROVIDER_FORBIDDEN_ORIGIN: settings,
  PROVIDER_UNAUTHORIZED: settings,
  PROVIDER_MODEL_MISSING: settings,
  CONSENT_REQUIRED: settings,
  NO_CAPTIONS: Option.none(),
  LIVE_VIDEO: Option.none(),
};

const ACTION_LABEL = {
  retry: "failure.retry",
  settings: "failure.settings",
} satisfies Record<FailureAction, MessageKey>;

export function isExpected({ code }: Failure): boolean {
  return code === "LIVE_VIDEO";
}

export function failureAdvice(failure: Failure, text: UiText): FailureAdvice {
  return {
    message: text.renderError(failure),
    action: FAILURE_ACTIONS[failure.code].map((kind) => ({
      kind,
      label: text.translate(ACTION_LABEL[kind]),
    })),
  };
}
