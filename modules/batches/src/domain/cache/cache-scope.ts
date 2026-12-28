import type { ContentBrief } from "@lambe/translation/domain/contract/content-brief";

export function cacheScopeOf(brief: ContentBrief): string {
  return brief.kind === "captions" ? `${brief.host}/${brief.videoId}` : brief.host;
}
