import type { SurfaceView } from "../../../domain/translation/surface-view";
import { commentText } from "../reading/code-comment";
import type { ReadBlock } from "../reading/read-block";
import { applyLayout, type Layout } from "./page-layout";

export interface Patch {
  original: Layout;
  translated: Layout;
  extras: Text[];
  parked: WeakSet<Node>;
  shown: SurfaceView;
}

export function slotLayout(read: ReadBlock, texts: string[]): Layout {
  const data = new Map<Text, string>();

  read.textNodes.forEach((node, index) => {
    const text = texts[index];

    if (text === undefined) return;

    const affix = read.commentAffixes.get(node);
    data.set(node, affix ? commentText(affix, text) : text);
  });

  return { arrangements: [], data, dropped: [] };
}

export function restore(patch: Patch): void {
  patch.shown = "original";

  for (const extra of patch.extras) {
    if (!extra.parentNode) continue;

    extra.parentNode.removeChild(extra);
    patch.parked.add(extra);
  }

  applyLayout(patch.original, patch.parked);
}

export function translate(patch: Patch): void {
  patch.shown = "translated";
  applyLayout(patch.translated, patch.parked);
}

export function siteText({ original, translated, shown }: Patch, text: Text): string {
  const source = original.data.get(text) ?? "";
  const written = shown === "translated" ? (translated.data.get(text) ?? source) : source;

  return text.data === written ? source : text.data;
}

export function keepSiteTexts(patch: Patch): void {
  for (const text of [...patch.original.data.keys()]) {
    patch.original.data.set(text, siteText(patch, text));
  }
}
