import type { ViewState } from "@lambe/translation/application/view-state";
import type { UiText } from "../i18n/ui-text";
import { DEFAULT_DOT_PLACE, type DotPlace } from "../settings/dot-place";
import { type ClickHandlers, createClickClassifier, type Scheduler } from "./click-classifier";
import { createFace } from "./dot-face";
import { mountDotMover } from "./dot-mover";
import { dotStateOf } from "./dot-state";
import { followGround, type GroundAt } from "./page-ground";

export interface DotHandlers extends ClickHandlers {
  onReach(): void;
  onMenu(anchor: DOMRect): void;
  onMove(): void;
  onPlace(place: DotPlace): void;
}

export interface Dot {
  render(state: ViewState): void;
  show(visible: boolean): void;
  place(place: DotPlace): void;
  anchor(): DOMRect;
  focus(): void;
  destroy(): void;
}

const REACH_MS = 100;

export const DOT_SELECTOR = "button.dot";

function createButton(text: UiText): HTMLButtonElement {
  const button = document.createElement("button");

  button.type = "button";
  button.className = "dot";
  button.hidden = true;
  button.setAttribute("aria-description", text.translate("dot.hint"));
  button.append(createFace(document));

  return button;
}

function windowScheduler(signal: AbortSignal): Scheduler {
  const timers = new Set<number>();

  signal.addEventListener("abort", () => {
    for (const id of timers) window.clearTimeout(id);
  });

  return {
    set(cb, ms) {
      const id = window.setTimeout(() => {
        timers.delete(id);
        cb();
      }, ms);

      timers.add(id);

      return id;
    },
    clear(id) {
      timers.delete(id);
      window.clearTimeout(id);
    },
  };
}

function followReach(
  button: HTMLButtonElement,
  scheduler: Scheduler,
  onReach: () => void,
  options: AddEventListenerOptions,
): void {
  let hovering: number | undefined;

  button.addEventListener(
    "pointerenter",
    () => {
      hovering = scheduler.set(onReach, REACH_MS);
    },
    options,
  );
  button.addEventListener(
    "pointerleave",
    () => {
      if (hovering !== undefined) scheduler.clear(hovering);
    },
    options,
  );
  button.addEventListener("focus", onReach, options);
}

export function mountDot(
  root: ShadowRoot,
  handlers: DotHandlers,
  text: UiText,
  groundAt: GroundAt,
): Dot {
  const button = createButton(text);
  const listeners = new AbortController();
  const { signal } = listeners;
  const options = { signal };
  const scheduler = windowScheduler(signal);
  const classifier = createClickClassifier(scheduler, handlers);
  const sense = followGround(button, groundAt, signal);
  const mover = mountDotMover(
    button,
    DEFAULT_DOT_PLACE,
    {
      onMove: () => handlers.onMove(),
      onPlace: (place) => {
        sense();
        handlers.onPlace(place);
      },
      onPress: () => classifier.pointerUp(),
    },
    signal,
  );

  followReach(button, scheduler, () => handlers.onReach(), options);
  button.addEventListener("mousedown", (event) => event.preventDefault(), options);
  button.addEventListener(
    "click",
    (event) => {
      event.stopPropagation();

      if (event.detail === 0) handlers.onSingle();
    },
    options,
  );
  button.addEventListener(
    "contextmenu",
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      mover.letGo();
      handlers.onMenu(button.getBoundingClientRect());
    },
    options,
  );

  const render = (state: ViewState): void => {
    const { status, label, done } = dotStateOf(state, text);

    button.setAttribute("data-status", status);
    button.style.setProperty("--lambe-dot-done", `${done}`);
    button.setAttribute("aria-busy", String(status === "busy"));
    button.setAttribute("aria-label", label);
    button.title = label;
  };

  render({ kind: "original" });
  root.append(button);
  sense();

  return {
    render,
    show(visible) {
      button.hidden = !visible;
    },
    place(place) {
      mover.show(place);
      sense();
    },
    anchor: () => button.getBoundingClientRect(),
    focus: () => button.focus(),
    destroy() {
      listeners.abort();
      button.remove();
    },
  };
}
