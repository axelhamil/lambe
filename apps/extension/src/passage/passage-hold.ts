import type { PassageKey } from "@lambe/settings/domain/pages/passage-key";
import { isTyping } from "./typing";

export interface Point {
  x: number;
  y: number;
}

export interface PassageHold {
  follow(key: PassageKey): void;
}

export const HOLD_MS = 400;

const KEY_NAME: Record<PassageKey, string | undefined> = {
  off: undefined,
  control: "Control",
  shift: "Shift",
  alt: "Alt",
};

const INTERRUPTIONS = ["pointerdown", "wheel", "blur"];

function isCombined({ ctrlKey, shiftKey, altKey, metaKey }: KeyboardEvent): boolean {
  return [ctrlKey, shiftKey, altKey, metaKey].filter(Boolean).length > 1;
}

function listenForHold(name: string, onHold: (point: Point) => void, signal: AbortSignal): void {
  const options = { capture: true, passive: true, signal };
  let pointer: Point | undefined;
  let holding: number | undefined;
  let pressed = false;
  let held = false;

  const interrupt = (): void => window.clearTimeout(holding);

  const hold = (): void => {
    if (pointer === undefined) return;

    held = true;
    onHold(pointer);
  };

  const press = (event: KeyboardEvent): void => {
    interrupt();

    if (event.key !== name || isCombined(event) || isTyping(event)) return;

    pressed = true;
    held = false;
    holding = window.setTimeout(hold, HOLD_MS);
  };

  const release = (event: KeyboardEvent): void => {
    interrupt();

    if (event.key !== name) return;

    pressed = false;

    if (held) event.preventDefault();
  };

  window.addEventListener(
    "pointermove",
    ({ clientX, clientY }) => {
      pointer = { x: clientX, y: clientY };
    },
    options,
  );
  document.documentElement.addEventListener(
    "pointerleave",
    () => {
      pointer = undefined;
    },
    { signal },
  );
  window.addEventListener(
    "keydown",
    (event) => {
      if (!pressed || event.key !== name) press(event);
    },
    options,
  );
  window.addEventListener("keyup", release, { capture: true, signal });
  window.addEventListener(
    "blur",
    () => {
      pressed = false;
    },
    options,
  );

  for (const type of INTERRUPTIONS) window.addEventListener(type, interrupt, options);

  signal.addEventListener("abort", interrupt);
}

export function watchPassageHold(onHold: (point: Point) => void, signal: AbortSignal): PassageHold {
  let followed: PassageKey = "off";
  let listening = new AbortController();

  return {
    follow(key) {
      if (key === followed) return;

      const name = KEY_NAME[key];

      listening.abort();
      listening = new AbortController();
      followed = key;

      if (name !== undefined)
        listenForHold(name, onHold, AbortSignal.any([signal, listening.signal]));
    },
  };
}
