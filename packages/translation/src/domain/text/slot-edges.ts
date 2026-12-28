const LEADING_MARKS = /^(\s*)([,;:.!?…)]+)(?=\s|$)(\s*)/u;

const TRAILING_MARKS = /([,;:.!?…]+)(\s*)$/u;

const WRITTEN_LEADING_MARKS = /^[,;:.!?…)，、；：。！？）]+/u;

const MOVED_LEADING_MARK = /^[,;:.](?=\s)\s*/u;

const MOVED_TRAILING_MARK = /(?<![.…])\s*[,;:.，、；：。]$/u;

const PUNCTUATION_END = /\p{P}$/u;

const FULL_WIDTH = /[，、；：。！？）]$/u;

interface Neighbours {
  previous: string;
  next: string;
}

function withLeadingEdge(slot: string, written: string, previous: string): string {
  const marks = LEADING_MARKS.exec(slot);

  if (marks === null) {
    const moved = TRAILING_MARKS.test(previous);

    return `${/^\s*/u.exec(slot)?.[0] ?? ""}${moved ? written.replace(MOVED_LEADING_MARK, "") : written}`;
  }

  const [, before = "", sourceMarks = "", after = ""] = marks;
  const own = WRITTEN_LEADING_MARKS.exec(written)?.[0] ?? "";
  const kept = own || sourceMarks;
  const gap = FULL_WIDTH.test(kept) ? "" : after;

  return `${before}${kept}${gap}${written.slice(own.length).trimStart()}`;
}

function withTrailingEdge(slot: string, written: string, next: string): string {
  const marks = TRAILING_MARKS.exec(slot);

  if (marks !== null) {
    const [, sourceMarks = "", after = ""] = marks;

    return `${written}${PUNCTUATION_END.test(written) ? "" : sourceMarks}${after}`;
  }

  const moved = LEADING_MARKS.test(next);

  return `${moved ? written.replace(MOVED_TRAILING_MARK, "") : written}${/\s*$/u.exec(slot)?.[0] ?? ""}`;
}

function isMarksOnly(slot: string): boolean {
  return slot.replace(LEADING_MARKS, "").trim() === "";
}

function fitSlot(slot: string, translated: string, { previous, next }: Neighbours): string {
  if (isMarksOnly(slot)) return slot;

  return withLeadingEdge(slot, withTrailingEdge(slot, translated.trim(), next), previous);
}

export function fitSlots(slots: string[], translated: string[]): string[] {
  return slots.map((slot, index) =>
    fitSlot(slot, translated[index] ?? slot, {
      previous: slots[index - 1] ?? "",
      next: slots[index + 1] ?? "",
    }),
  );
}
