import { prefersReducedMotion } from "../../shell/page/motion";

const READING_LINE = 0.35;

const SETTLING_FRAMES = 4;

const CURRENT_ROW = "li:has(> [aria-current])";

function currentRow(scroller: HTMLElement): HTMLElement | null {
  return scroller.querySelector<HTMLElement>(CURRENT_ROW);
}

function readingTop(scroller: HTMLElement): number {
  const row = currentRow(scroller);

  if (row === null) return 0;

  return row.offsetTop - (scroller.clientHeight - row.offsetHeight) * READING_LINE;
}

export function settleOnCurrent(
  scroller: HTMLElement,
  isFollowed: () => boolean,
  frames = SETTLING_FRAMES,
): void {
  if (!isFollowed()) return;

  scroller.scrollTo({ top: readingTop(scroller), behavior: "instant" });

  if (frames > 0)
    window.requestAnimationFrame(() => settleOnCurrent(scroller, isFollowed, frames - 1));
}

export function glideToCurrent(scroller: HTMLElement, isFollowed: () => boolean): void {
  const top = readingTop(scroller);
  const near = Math.abs(top - scroller.scrollTop) < scroller.clientHeight;

  if (near && !prefersReducedMotion()) scroller.scrollTo({ top, behavior: "smooth" });
  else settleOnCurrent(scroller, isFollowed);
}

export function isCurrentShown(scroller: HTMLElement): boolean {
  const row = currentRow(scroller);

  if (row === null) return true;

  const top = row.offsetTop - scroller.scrollTop;

  return top >= 0 && top + row.offsetHeight <= scroller.clientHeight;
}

export function focusRow(row: HTMLElement): void {
  const scroller = row.parentElement;

  if (scroller === null) return;

  const bottom = row.offsetTop + row.offsetHeight - scroller.clientHeight;

  scroller.scrollTo({
    top: Math.min(row.offsetTop, Math.max(bottom, scroller.scrollTop)),
    behavior: "instant",
  });
  row.querySelector("button")?.focus({ preventScroll: true });
}
