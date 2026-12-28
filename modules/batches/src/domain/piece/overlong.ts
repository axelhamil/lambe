import { totalWidth } from "./draft-text";

const USUAL_GROWTH = 1.5;

const SHORT_TEXT_MARGIN = 30;

export function isOverlong(source: string, written: string): boolean {
  return totalWidth(written) > totalWidth(source) * USUAL_GROWTH + SHORT_TEXT_MARGIN;
}
