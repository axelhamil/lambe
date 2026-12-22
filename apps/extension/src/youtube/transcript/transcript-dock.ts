import { YOUTUBE_SELECTORS } from "@lambe/translation/infrastructure/youtube/youtube-selectors";
import { controlsLift } from "../controls-lift";

export type Dock = "column" | "below" | "over";

interface Berth {
  dock: Dock;
  parent: Element;
}

export interface TranscriptDock {
  attach(): boolean;
  release(): void;
}

const WIDE_PLAYER_PX = 1000;
const ROOM_PROPERTY = "--lambe-transcript-room";
const HEIGHT_PROPERTY = "--lambe-transcript-height";
const FOCUS_EVENTS = ["focusin", "pointerdown"];
const LIFT_PROPERTY = "--lambe-controls-lift";

function shown(doc: Document, selector: string): Element | undefined {
  return [...doc.querySelectorAll(selector)].find(
    (element) => element.getBoundingClientRect().width > 0,
  );
}

function isBeside(column: Element, player: DOMRect): boolean {
  const { left, top } = column.getBoundingClientRect();

  return left >= player.right - 1 && top < player.bottom;
}

export function berthFor(doc: Document, player: Element): Berth | undefined {
  const frame = player.getBoundingClientRect();
  const over: Berth = { dock: "over", parent: player };

  if (doc.fullscreenElement) return over;

  const column = shown(doc, YOUTUBE_SELECTORS.secondaryColumn);

  if (column !== undefined && isBeside(column, frame)) return { dock: "column", parent: column };

  if (frame.width >= WIDE_PLAYER_PX) return over;

  const below = shown(doc, YOUTUBE_SELECTORS.belowPlayer);

  return below === undefined ? undefined : { dock: "below", parent: below };
}

export function createTranscriptDock(host: HTMLElement, onMove: () => void): TranscriptDock {
  const doc = host.ownerDocument;
  let player: HTMLElement | undefined;
  let focused: HTMLElement | undefined;

  const leaveRoom = (): void => {
    player?.style.removeProperty(ROOM_PROPERTY);
  };

  const measure = (dock: Dock, frame: HTMLElement): void => {
    host.style.setProperty(
      HEIGHT_PROPERTY,
      `${Math.round(frame.getBoundingClientRect().height)}px`,
    );
    host.style.setProperty(LIFT_PROPERTY, `${controlsLift(frame)}px`);

    if (dock === "over") {
      const covered = frame.getBoundingClientRect().right - host.getBoundingClientRect().left;

      frame.style.setProperty(ROOM_PROPERTY, `${Math.max(0, Math.round(covered))}px`);
    } else leaveRoom();
  };

  const trackFocus = (event: Event): void => {
    const [target] = event.composedPath();
    const isInside = target instanceof HTMLElement && host.shadowRoot?.contains(target) === true;

    if (!isInside) focused = undefined;
    else if (event.type === "focusin") focused = target;
  };

  const keepFocus = (): void => {
    if (!host.shadowRoot?.activeElement) focused?.focus({ preventScroll: true });
  };

  return {
    attach() {
      const found = doc.querySelector(YOUTUBE_SELECTORS.player);
      const berth = found === null ? undefined : berthFor(doc, found);

      if (!(found instanceof HTMLElement) || berth === undefined) return false;

      if (player !== found) leaveRoom();

      player = found;
      host.setAttribute("data-dock", berth.dock);

      const moves = host.parentElement !== berth.parent;

      if (moves) berth.parent.prepend(host);

      for (const type of FOCUS_EVENTS) doc.addEventListener(type, trackFocus, true);

      keepFocus();
      measure(berth.dock, found);

      if (moves) onMove();

      return true;
    },
    release() {
      for (const type of FOCUS_EVENTS) doc.removeEventListener(type, trackFocus, true);

      leaveRoom();
      focused = undefined;
      host.remove();
    },
  };
}
