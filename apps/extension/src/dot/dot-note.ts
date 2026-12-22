import type { UiText } from "../i18n/ui-text";
import { createPanel, PAGE_HOST_CSS } from "../panels/panel";
import type { NoteContent } from "./note";
import type { GroundAt } from "./page-ground";

export interface DotNoteDeps {
  text: UiText;
  groundAt: GroundAt;
  dot: { anchor(): DOMRect; focus(): void };
  dotHost: Element;
}

export interface DotNote {
  host: HTMLElement;
  open(content: NoteContent): void;
  follow(): void;
  isOpen(): boolean;
  close(): void;
  destroy(): void;
}

export const BRIEF_MS = 8000;

const NOTE_TAG = "lambe-note";

const KEPT_FROM_PAGE = ["pointerdown", "click", "keydown"];

export function mountDotNote({ text, groundAt, dot, dotHost }: DotNoteDeps): DotNote {
  const host = document.createElement(NOTE_TAG);
  const panel = createPanel(host, PAGE_HOST_CSS);
  const listeners = new AbortController();
  const { signal } = listeners;
  let shown: NoteContent | undefined;
  let dark = false;
  let closing: number | undefined;

  const keepOpen = (): void => window.clearTimeout(closing);

  const close = (): void => {
    if (shown === undefined) return;

    const focused = document.activeElement === host;

    keepOpen();
    shown = undefined;
    panel.hide();
    host.remove();

    if (focused) dot.focus();
  };

  const closeSoon = (): void => {
    keepOpen();

    if (shown?.brief) closing = window.setTimeout(close, BRIEF_MS);
  };

  const draw = (): void => {
    if (shown === undefined) return;

    const { role, message, actions } = shown;

    panel.show(
      {
        panel: "dot-note",
        props: {
          role,
          message,
          actions: actions.map(({ label, run }) => ({
            label,
            run() {
              close();
              run();
            },
          })),
          closeLabel: text.translate("failure.close"),
          onClose: close,
          anchor: dot.anchor,
        },
      },
      dark,
    );
  };

  host.addEventListener("pointerenter", keepOpen);
  host.addEventListener("focusin", keepOpen);
  host.addEventListener("pointerleave", closeSoon);
  host.addEventListener("focusout", closeSoon);

  for (const type of KEPT_FROM_PAGE)
    host.addEventListener(type, (event) => event.stopPropagation());

  window.addEventListener(
    "keydown",
    (event) => {
      if (shown === undefined || event.key !== "Escape") return;

      const path = event.composedPath();

      if (!path.includes(host) && !path.includes(dotHost)) return;

      event.stopPropagation();
      close();
    },
    { capture: true, signal },
  );
  window.addEventListener("resize", draw, { signal });

  return {
    host,
    open(content) {
      const { x, y, width, height } = dot.anchor();

      shown = content;
      dark = groundAt(x + width / 2, y + height / 2).dark;
      document.documentElement.append(host);
      draw();
      closeSoon();
    },
    follow: draw,
    isOpen: () => shown !== undefined,
    close,
    destroy() {
      listeners.abort();
      close();
    },
  };
}
