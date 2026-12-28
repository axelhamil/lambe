import type { ContentBrief } from "@lambe/translation/domain/contract/content-brief";

export const PROMPT_VERSION = "6";

export const CAPTION_PROMPT_VERSION = "c3";

export function promptVersionOf(brief: ContentBrief, guidelinesId: string): string {
  if (brief.kind === "captions") return CAPTION_PROMPT_VERSION;

  if (guidelinesId === "") return PROMPT_VERSION;

  return `${PROMPT_VERSION}+${guidelinesId}`;
}
