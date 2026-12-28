import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";

export interface CaptionError {
  code: "NO_CAPTIONS" | "LIVE_VIDEO" | "CAPTIONS_REFUSED" | "CAPTIONS_RATE_LIMITED";
  message: string;
  params?: Record<string, string>;
}

export type CaptionFailure = ProviderError | CaptionError;

export type CaptionLoadFailure = "empty" | "rate-limited";

const LOAD_ERRORS: Record<CaptionLoadFailure, CaptionError> = {
  empty: { code: "CAPTIONS_REFUSED", message: "YouTube sent an empty caption file." },
  "rate-limited": {
    code: "CAPTIONS_RATE_LIMITED",
    message: "YouTube is limiting caption requests.",
  },
};

export function captionLoadError(failure: CaptionLoadFailure): CaptionError {
  return LOAD_ERRORS[failure];
}

export function noCaptions(): CaptionError {
  return { code: "NO_CAPTIONS", message: "This video has no captions to translate." };
}

export function liveVideo(): CaptionError {
  return { code: "LIVE_VIDEO", message: "Live videos are not supported." };
}

export function isUntranslatable({ code }: CaptionFailure): boolean {
  return code === "NO_CAPTIONS" || code === "LIVE_VIDEO";
}
