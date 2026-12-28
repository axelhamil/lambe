import type { DotPlace } from "@lambe/settings/domain/pages/dot-place";
import { viewport } from "../../shell/page/placement";

export interface DotMoverEvents {
  onMove(): void;
  onPlace(place: DotPlace): void;
  onPress(): void;
}

export interface DotMover {
  show(place: DotPlace): void;
  letGo(): void;
}

interface Drag {
  pointerId: number;
  fromX: number;
  fromY: number;
  fromTop: number;
  origin: DotPlace;
  moved: boolean;
}

const MOUSE_THRESHOLD = 4;
const TOUCH_THRESHOLD = 10;
const KEY_STEP = 24;
const SAVE_DELAY_MS = 300;
const GLIDE = { duration: 240, easing: "cubic-bezier(0.23, 1, 0.32, 1)" };
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const KEY_MOVES: Record<string, { by: number } | { side: DotPlace["side"] }> = {
  ArrowUp: { by: -KEY_STEP },
  ArrowDown: { by: KEY_STEP },
  ArrowLeft: { side: "left" },
  ArrowRight: { side: "right" },
};

export function mountDotMover(
  dot: HTMLElement,
  initial: DotPlace,
  events: DotMoverEvents,
  signal: AbortSignal,
): DotMover {
  const options = { signal };
  let place = initial;
  let drag: Drag | undefined;
  let saving: number | undefined;
  let glide: Animation | undefined;

  const draw = (next: DotPlace): void => {
    place = next;
    dot.style.setProperty("--lambe-dot-height", `${next.height}`);
    dot.setAttribute("data-side", next.side);
  };

  const heightAt = (top: number): number => {
    const room = viewport().height - dot.offsetHeight;

    return room > 0 ? Math.max(0, Math.min(1, top / room)) : 0;
  };

  const topNow = (): number => place.height * (viewport().height - dot.offsetHeight);

  const glideTo = (next: DotPlace): void => {
    const before = dot.getBoundingClientRect();

    glide?.cancel();
    draw(next);

    if (window.matchMedia(REDUCED_MOTION).matches) return;

    const after = dot.getBoundingClientRect();
    const start = `translate(${before.left - after.left}px, ${before.top - after.top}px)`;

    glide = dot.animate([{ transform: start }, { transform: "translate(0px, 0px)" }], GLIDE);
  };

  const endDrag = (): Drag | undefined => {
    const finished = drag;

    drag = undefined;
    dot.classList.remove("dragging");

    return finished;
  };

  const save = (): void => {
    if (saving === undefined) return;

    window.clearTimeout(saving);
    saving = undefined;
    events.onPlace(place);
  };

  dot.addEventListener(
    "pointerdown",
    (event) => {
      event.stopPropagation();

      if (event.button !== 0 || drag !== undefined) return;

      save();
      drag = {
        pointerId: event.pointerId,
        fromX: event.clientX,
        fromY: event.clientY,
        fromTop: topNow(),
        origin: place,
        moved: false,
      };
      dot.setPointerCapture(event.pointerId);
    },
    options,
  );

  dot.addEventListener(
    "pointermove",
    (event) => {
      if (drag?.pointerId !== event.pointerId) return;

      const dx = event.clientX - drag.fromX;
      const dy = event.clientY - drag.fromY;
      const threshold = event.pointerType === "touch" ? TOUCH_THRESHOLD : MOUSE_THRESHOLD;

      if (!drag.moved && Math.hypot(dx, dy) < threshold) return;

      const side = event.clientX < viewport().width / 2 ? "left" : "right";
      const next: DotPlace = { side, height: heightAt(drag.fromTop + dy) };

      drag.moved = true;
      dot.classList.add("dragging");

      if (side === place.side) draw(next);
      else glideTo(next);

      events.onMove();
    },
    options,
  );

  dot.addEventListener(
    "pointerup",
    (event) => {
      event.stopPropagation();

      if (drag?.pointerId !== event.pointerId) return;

      if (endDrag()?.moved) events.onPlace(place);
      else events.onPress();
    },
    options,
  );

  dot.addEventListener(
    "pointercancel",
    (event) => {
      if (drag?.pointerId !== event.pointerId) return;

      const cancelled = endDrag();

      if (!cancelled?.moved) return;

      glideTo(cancelled.origin);
      events.onMove();
    },
    options,
  );

  dot.addEventListener(
    "keydown",
    (event) => {
      const move = KEY_MOVES[event.key];

      if (move === undefined || event.altKey || event.ctrlKey || event.metaKey) return;

      event.preventDefault();
      event.stopPropagation();
      glide?.cancel();
      draw(
        "side" in move
          ? { ...place, side: move.side }
          : { ...place, height: heightAt(topNow() + move.by) },
      );
      window.clearTimeout(saving);
      saving = window.setTimeout(save, SAVE_DELAY_MS);
      events.onMove();
    },
    options,
  );

  dot.addEventListener("blur", save, options);
  signal.addEventListener("abort", save);
  draw(initial);

  return {
    show(next) {
      if (drag === undefined && saving === undefined) draw(next);
    },
    letGo() {
      endDrag();
    },
  };
}
