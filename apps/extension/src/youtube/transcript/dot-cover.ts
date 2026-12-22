const DOT_TAG = "lambe-dot";
const GAP_PX = 4;

export function dotCover(panel: HTMLElement): number {
  const doc = panel.ownerDocument;

  if (doc.fullscreenElement) return 0;

  const dot = doc.querySelector(DOT_TAG)?.shadowRoot?.querySelector(".dot");
  const edge = panel.parentElement?.getBoundingClientRect().right ?? 0;

  if (!(dot instanceof HTMLElement) || dot.offsetWidth === 0 || dot.offsetLeft < edge / 2) return 0;

  return Math.max(0, Math.round(edge - dot.offsetLeft + GAP_PX));
}
