import { clamp } from "../../shell/page/placement";

const PAGE_ROWS = 10;

const STEPS: Record<string, number> = {
  ArrowUp: -1,
  ArrowDown: 1,
  PageUp: -PAGE_ROWS,
  PageDown: PAGE_ROWS,
  Home: Number.NEGATIVE_INFINITY,
  End: Number.POSITIVE_INFINITY,
};

export const LIST_KEYS = [...Object.keys(STEPS), "Enter", " "];

export function rowAfterKey(
  key: string,
  row: HTMLElement | null,
  list: HTMLElement,
): HTMLElement | undefined {
  const step = STEPS[key];
  const rows = [...list.querySelectorAll<HTMLElement>("li")];

  if (step === undefined || row === null) return undefined;

  return rows[clamp(rows.indexOf(row) + step, 0, rows.length - 1)];
}
