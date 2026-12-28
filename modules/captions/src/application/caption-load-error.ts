export type CaptionLoadFailure = "empty" | "rate-limited";

export interface CaptionLoadError {
  code: "CAPTIONS_REFUSED" | "CAPTIONS_RATE_LIMITED";
  message: string;
  params?: Record<string, string>;
}

const LOAD_ERRORS: Record<CaptionLoadFailure, CaptionLoadError> = {
  empty: { code: "CAPTIONS_REFUSED", message: "YouTube sent an empty caption file." },
  "rate-limited": {
    code: "CAPTIONS_RATE_LIMITED",
    message: "YouTube is limiting caption requests.",
  },
};

export function captionLoadError(failure: CaptionLoadFailure): CaptionLoadError {
  return LOAD_ERRORS[failure];
}
