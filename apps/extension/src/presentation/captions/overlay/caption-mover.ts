import type { CaptionPlace } from "@lambe/settings/domain/captions/caption-style";
import {
  type Box,
  type Direction,
  HOME_PLACE,
  heldEdge,
  placeOf,
  type Size,
  stepFrom,
} from "./caption-place";

export interface CaptionMoverEvents {
  onMove(place: CaptionPlace | undefined): void;
  onClick(event: MouseEvent): void;
}

export interface CaptionMover {
  show(place: CaptionPlace | undefined): void;
  nudge(direction: Direction): void;
  reset(): void;
  destroy(): void;
}

interface Drag {
  pointerId: number;
  fromX: number;
  fromY: number;
  box: Box;
  player: Size;
  moved: boolean;
}

const DRAG_THRESHOLD = 4;
const SAVE_DELAY_MS = 300;
const GLIDE = { duration: 200, easing: "cubic-bezier(0.23, 1, 0.32, 1)" };
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

export function mountCaptionMover(
  host: HTMLElement,
  box: HTMLElement,
  events: CaptionMoverEvents,
): CaptionMover {
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let saved: CaptionPlace | undefined;
  let held: CaptionPlace | undefined;
  let drag: Drag | undefined;
  let dropped = false;
  let glide: Animation | undefined;
  let saving: number | undefined;

  const place = (): CaptionPlace => held ?? saved ?? HOME_PLACE;

  const draw = (): void => {
    const { x, y } = place();

    box.style.setProperty("--lambe-caption-x", `${x}`);
    box.style.setProperty("--lambe-caption-y", `${y}`);
    host.setAttribute("data-edge", heldEdge(place()));
  };

  const shownBox = (): Box => {
    const player = host.getBoundingClientRect();
    const { left, top, width, height } = box.getBoundingClientRect();

    return { left: left - player.left, top: top - player.top, width, height };
  };

  const stopGlide = (): void => {
    glide?.cancel();
    glide = undefined;
  };

  const withoutLiftGlide = (change: () => void): void => {
    host.setAttribute("data-still", "");
    change();
    box.getBoundingClientRect();
    host.removeAttribute("data-still");
  };

  const goHome = (): void => {
    const before = shownBox();

    stopGlide();
    saved = undefined;
    withoutLiftGlide(draw);

    if (window.matchMedia(REDUCED_MOTION).matches) return;

    const after = shownBox();
    const start = `translate(${before.left - after.left}px, ${before.top - after.top}px)`;

    glide = box.animate([{ transform: start }, { transform: "translate(0px, 0px)" }], {
      ...GLIDE,
      composite: "add",
    });
  };

  const save = (): void => {
    window.clearTimeout(saving);
    saving = undefined;

    if (held === undefined) return;

    saved = held;
    held = undefined;
    events.onMove(saved);
  };

  const forget = (): void => {
    window.clearTimeout(saving);
    saving = undefined;
    held = undefined;
  };

  const reset = (): void => {
    if (saved === undefined && held === undefined) return;

    forget();
    goHome();
    events.onMove(undefined);
  };

  const startMoving = (started: Drag): void => {
    started.moved = true;
    stopGlide();
    host.setAttribute("data-dragging", "");
  };

  const release = (): boolean => {
    const moved = drag?.moved ?? false;

    drag = undefined;
    host.removeAttribute("data-dragging");

    return moved;
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || drag !== undefined) return;

    save();
    drag = {
      pointerId: event.pointerId,
      fromX: event.clientX,
      fromY: event.clientY,
      box: shownBox(),
      player: host.getBoundingClientRect(),
      moved: false,
    };
    box.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (drag?.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.fromX;
    const dy = event.clientY - drag.fromY;

    if (!drag.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;

      startMoving(drag);
    }

    const { box: from, player } = drag;

    held = placeOf({ ...from, left: from.left + dx, top: from.top + dy }, player);
    draw();
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (drag?.pointerId !== event.pointerId) return;

    dropped = release();
    save();
  };

  const onLostCapture = (event: PointerEvent): void => {
    if (drag?.pointerId !== event.pointerId) return;

    release();
    forget();
    draw();
  };

  const onAnyClick = (event: MouseEvent): void => {
    if (!dropped || !event.composedPath().includes(host)) return;

    dropped = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  const onAnyPointerDown = (): void => {
    dropped = false;
  };

  const onNativeDrag = (event: DragEvent): void => {
    if (drag !== undefined) event.preventDefault();
  };

  const onClick = (event: MouseEvent): void => {
    event.stopPropagation();
    events.onClick(event);
  };

  const onDoubleClick = (event: MouseEvent): void => {
    event.stopPropagation();
    reset();
  };

  box.addEventListener("pointerdown", onPointerDown, options);
  box.addEventListener("pointermove", onPointerMove, options);
  box.addEventListener("pointerup", onPointerUp, options);
  box.addEventListener("lostpointercapture", onLostCapture, options);
  box.addEventListener("click", onClick, options);
  box.addEventListener("dblclick", onDoubleClick, options);
  window.addEventListener("pointerdown", onAnyPointerDown, { ...options, capture: true });
  window.addEventListener("dragstart", onNativeDrag, { ...options, capture: true });
  window.addEventListener("click", onAnyClick, { ...options, capture: true });
  draw();

  return {
    show(next) {
      const leaves = saved !== undefined && next === undefined && held === undefined;

      if (leaves) {
        goHome();

        return;
      }

      saved = next;
      draw();
    },
    nudge(direction) {
      stopGlide();
      withoutLiftGlide(() => {
        held = stepFrom(place(), direction, shownBox(), host.getBoundingClientRect());
        draw();
      });
      window.clearTimeout(saving);
      saving = window.setTimeout(save, SAVE_DELAY_MS);
    },
    reset,
    destroy() {
      save();
      listeners.abort();
    },
  };
}
