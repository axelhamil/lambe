import { YOUTUBE_SELECTORS } from "@lambe/captions/infrastructure/youtube/surface/youtube-selectors";
import { controlsLift } from "../player/controls-lift";
import { type PlayerStage, playerStage } from "../player/player-stage";
import { dotCover } from "./dot-cover";

export type Dock = "column" | "below" | "over";

interface Berth {
  dock: Dock;
  parent: Element;
}

export interface TranscriptDock {
  hasRoom(): boolean;
  attach(): boolean;
  release(): void;
}

const WIDE_PLAYER_PX = 1000;
const ROOM_PROPERTY = "--lambe-transcript-room";
const HEIGHT_PROPERTY = "--lambe-transcript-height";
const FOCUS_EVENTS = ["focusin", "pointerdown"];
const DOT_PROPERTY = "--lambe-dot-cover";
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

export function berthFor(doc: Document, stage: PlayerStage): Berth | undefined {
  if (stage.page === "shorts") return undefined;

  const frame = stage.player.getBoundingClientRect();
  const over: Berth = { dock: "over", parent: stage.element };

  if (doc.fullscreenElement) return over;

  const column = shown(doc, YOUTUBE_SELECTORS.secondaryColumn);

  if (column !== undefined && isBeside(column, frame)) return { dock: "column", parent: column };

  if (frame.width >= WIDE_PLAYER_PX) return over;

  const below = shown(doc, YOUTUBE_SELECTORS.belowPlayer);

  return below === undefined ? undefined : { dock: "below", parent: below };
}

export function createTranscriptDock(host: HTMLElement, onMove: () => void): TranscriptDock {
  const doc = host.ownerDocument;
  let stage: PlayerStage | undefined;
  let focused: HTMLElement | undefined;

  const leaveRoom = (): void => {
    stage?.element.style.removeProperty(ROOM_PROPERTY);
  };

  const measure = (dock: Dock, docked: PlayerStage): void => {
    const frame = docked.player;

    host.style.setProperty(
      HEIGHT_PROPERTY,
      `${Math.round(frame.getBoundingClientRect().height)}px`,
    );
    host.style.setProperty(LIFT_PROPERTY, `${controlsLift(docked)}px`);
    host.style.setProperty(DOT_PROPERTY, `${dotCover(host)}px`);

    if (dock === "over") {
      const covered = frame.getBoundingClientRect().right - host.getBoundingClientRect().left;

      docked.element.style.setProperty(ROOM_PROPERTY, `${Math.max(0, Math.round(covered))}px`);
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
    hasRoom() {
      const found = playerStage(doc);

      return found !== undefined && berthFor(doc, found) !== undefined;
    },
    attach() {
      const found = playerStage(doc);
      const berth = found && berthFor(doc, found);

      if (found === undefined || berth === undefined) return false;

      if (stage?.player !== found.player) leaveRoom();

      stage = found;
      host.setAttribute("data-page", found.page);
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
