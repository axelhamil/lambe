import type { UiText } from "../../shell/i18n/ui-text";
import { type GroundAt, isDarkUnder } from "../../shell/page/page-ground";
import type { NoteContent } from "../../shell/panels/note";
import { createPagePanel } from "../../shell/panels/panel";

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

export function mountDotNote({ text, groundAt, dot, dotHost }: DotNoteDeps): DotNote {
  const { host, panel } = createPagePanel(NOTE_TAG);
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
      shown = content;
      dark = isDarkUnder(dot.anchor(), groundAt);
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
