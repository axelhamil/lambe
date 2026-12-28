export interface CaptionError {
  code: "NO_CAPTIONS" | "LIVE_VIDEO";
  message: string;
  params?: Record<string, string>;
}

export function noCaptions(): CaptionError {
  return { code: "NO_CAPTIONS", message: "This video has no captions to translate." };
}

export function liveVideo(): CaptionError {
  return { code: "LIVE_VIDEO", message: "Live videos are not supported." };
}
