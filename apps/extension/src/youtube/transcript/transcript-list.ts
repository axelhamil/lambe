import {
  spokenLineAt,
  type Transcript,
  type TranscriptLine,
} from "@lambe/translation/domain/caption/transcript";
import type { UiText } from "../../i18n/ui-text";
import { HOUR_MS } from "./clock";
import { createTranscriptRow, type TranscriptRow } from "./transcript-row";

export interface TranscriptList {
  element: HTMLElement;
  render(transcript: Transcript, timeMs: number): void;
  clear(): void;
  follow(timeMs: number): void;
  search(query: string): void;
  count(): number;
  focusFirst(): void;
  settle(): void;
}

const READING_LINE = 0.35;
const PAGE_ROWS = 10;
const SETTLING_FRAMES = 4;
const USER_SCROLLS = ["wheel", "touchmove"];
const CURRENT = "aria-current";

const STEPS: Record<string, number> = {
  ArrowUp: -1,
  ArrowDown: 1,
  PageUp: -PAGE_ROWS,
  PageDown: PAGE_ROWS,
  Home: Number.NEGATIVE_INFINITY,
  End: Number.POSITIVE_INFINITY,
};

export const LIST_KEYS = [...Object.keys(STEPS), "Enter", " "];

export function createTranscriptList(
  doc: Document,
  onSeek: (ms: number) => void,
  text: UiText,
): TranscriptList {
  const element = doc.createElement("div");
  const scroller = doc.createElement("ol");
  const resume = doc.createElement("button");
  let rows: TranscriptRow[] = [];
  let lines: TranscriptLine[] = [];
  let shownKey = "";
  let current = -1;
  let tabStop = 0;
  let following = true;
  let query = "";

  element.className = "list";
  scroller.setAttribute("aria-label", text.translate("youtube.transcript.list"));
  resume.type = "button";
  resume.className = "resume action";
  resume.textContent = text.translate("youtube.transcript.resume");
  element.append(scroller, resume);

  const showResume = (): void => {
    resume.hidden = following || query !== "" || current < 0;
  };

  const isFollowed = (): boolean => following && query === "";

  const readingTop = (): number => {
    const item = rows[Math.max(0, current)]?.item;

    if (item === undefined) return 0;

    return item.offsetTop - (scroller.clientHeight - item.offsetHeight) * READING_LINE;
  };

  const settle = (frames = SETTLING_FRAMES): void => {
    if (!isFollowed()) return;

    scroller.scrollTo({ top: readingTop(), behavior: "instant" });

    if (frames > 0) window.requestAnimationFrame(() => settle(frames - 1));
  };

  const isCurrentShown = (): boolean => {
    const item = rows[current]?.item;

    if (item === undefined) return true;

    const top = item.offsetTop - scroller.scrollTop;

    return top >= 0 && top + item.offsetHeight <= scroller.clientHeight;
  };

  const glide = (): void => {
    const top = readingTop();
    const near = Math.abs(top - scroller.scrollTop) < scroller.clientHeight;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (near && !calm) scroller.scrollTo({ top, behavior: "smooth" });
    else settle();
  };

  const setFollowing = (next: boolean): void => {
    following = next;
    showResume();
  };

  const stopFollowing = (): void => setFollowing(false);

  const holdTab = (index: number): void => {
    const previous = rows[tabStop];
    const next = rows[index];

    if (previous !== undefined) previous.button.tabIndex = -1;
    if (next !== undefined) next.button.tabIndex = 0;

    tabStop = index;
  };

  const reveal = ({ item }: TranscriptRow): void => {
    const bottom = item.offsetTop + item.offsetHeight - scroller.clientHeight;

    scroller.scrollTo({
      top: Math.min(item.offsetTop, Math.max(bottom, scroller.scrollTop)),
      behavior: "instant",
    });
  };

  const focusRow = (index: number): void => {
    const row = rows[index];

    if (row === undefined) return;

    if (index !== current) stopFollowing();

    holdTab(index);
    reveal(row);
    row.button.focus({ preventScroll: true });
  };

  const visibleRows = (): number[] =>
    rows.flatMap(({ item }, index) => (item.hidden ? [] : [index]));

  const rowOf = (event: Event): number => {
    const path = event.composedPath();

    return rows.findIndex(({ button }) => path.includes(button));
  };

  const setCurrent = (index: number): void => {
    if (index === current) return;

    rows[current]?.button.removeAttribute(CURRENT);
    rows[index]?.button.setAttribute(CURRENT, "true");
    current = index;

    if (query === "" && rows[tabStop]?.button.matches(":focus") !== true)
      holdTab(Math.max(0, index));

    showResume();
  };

  const rebuild = (transcript: Transcript): void => {
    rows = transcript.lines.map((line) => createTranscriptRow(doc, line, transcript, text));
    current = -1;
    tabStop = 0;
    following = true;
    scroller.toggleAttribute("data-hours", (rows.at(-1)?.startMs ?? 0) >= HOUR_MS);
    scroller.replaceChildren(...rows.map(({ item }) => item));
  };

  const applySearch = (): void => {
    for (const row of rows) row.search(query);

    const visible = visibleRows();

    if (!visible.includes(tabStop)) holdTab(visible[0] ?? 0);
  };

  scroller.addEventListener("click", (event) => {
    const row = rows[rowOf(event)];

    if (row === undefined) return;

    setFollowing(true);
    onSeek(row.startMs);
  });
  scroller.addEventListener("keydown", (event) => {
    const step = STEPS[event.key];
    const visible = visibleRows();
    const position = visible.indexOf(rowOf(event));

    if (step === undefined || position === -1) return;

    event.preventDefault();
    focusRow(visible[Math.max(0, Math.min(visible.length - 1, position + step))] ?? 0);
  });
  scroller.addEventListener("pointerdown", (event) => {
    if (event.target === scroller || event.button === 1) stopFollowing();
  });
  resume.addEventListener("click", () => {
    setFollowing(true);
    holdTab(Math.max(0, current));
    rows[tabStop]?.button.focus({ preventScroll: true });
    settle();
  });

  for (const type of USER_SCROLLS)
    scroller.addEventListener(type, stopFollowing, { passive: true });

  showResume();

  return {
    element,
    render(transcript, timeMs) {
      const { videoId, source, target } = transcript;
      const key = [videoId.value, source.value, target.value, transcript.lines.length].join(" ");
      const opened = key !== shownKey;

      if (opened) rebuild(transcript);

      shownKey = key;
      lines = transcript.lines;
      lines.forEach((line, index) => {
        rows[index]?.render(line, query);
      });
      setCurrent(spokenLineAt(lines, timeMs));

      if (opened) holdTab(Math.max(0, current));

      if (opened || (isFollowed() && !isCurrentShown())) settle();
    },
    clear() {
      shownKey = "";
      rows = [];
      lines = [];
      current = -1;
      scroller.replaceChildren();
      showResume();
    },
    follow(timeMs) {
      const before = current;

      setCurrent(spokenLineAt(lines, timeMs));

      if (current !== before && isFollowed()) glide();
    },
    search(next) {
      query = next.trim();
      applySearch();
      showResume();

      if (query === "") settle();
      else scroller.scrollTop = 0;
    },
    count: () => visibleRows().length,
    focusFirst() {
      focusRow(query === "" ? tabStop : (visibleRows()[0] ?? 0));
    },
    settle: () => settle(),
  };
}
