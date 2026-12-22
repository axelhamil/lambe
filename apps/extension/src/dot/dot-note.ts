import { crossIcon } from "../brand/cross-icon";
import type { UiText } from "../i18n/ui-text";
import { placeBeside } from "./placement";

export interface NoteAction {
  label: string;
  run(): void;
}

export interface NoteContent {
  role: "alert" | "status";
  message: string;
  actions: NoteAction[];
  brief: boolean;
}

export interface DotNote {
  open(content: NoteContent): void;
  follow(): void;
  isOpen(): boolean;
  close(): void;
  destroy(): void;
}

export const BRIEF_MS = 8000;

export function mountDotNote(
  shadow: ShadowRoot,
  text: UiText,
  dot: { anchor(): DOMRect; focus(): void },
): DotNote {
  const note = document.createElement("div");
  const sentence = document.createElement("p");
  const buttons = document.createElement("div");
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let brief = false;
  let closing: number | undefined;

  note.className = "note";
  note.hidden = true;
  buttons.className = "note-actions";

  const keepOpen = (): void => window.clearTimeout(closing);

  const close = (): void => {
    if (note.hidden) return;

    const focused = note.contains(shadow.activeElement);

    keepOpen();
    note.hidden = true;
    sentence.replaceChildren();

    if (focused) dot.focus();
  };

  const closeSoon = (): void => {
    keepOpen();

    if (brief) closing = window.setTimeout(close, BRIEF_MS);
  };

  const button = (
    className: string,
    content: string | SVGElement,
    run?: () => void,
  ): HTMLButtonElement => {
    const created = document.createElement("button");

    created.type = "button";
    created.className = className;
    created.append(content);
    created.addEventListener("click", () => {
      close();
      run?.();
    });

    return created;
  };

  const dismiss = button("note-close", crossIcon(document));

  dismiss.setAttribute("aria-label", text.translate("failure.close"));
  note.append(sentence, buttons, dismiss);

  const follow = (): void => {
    if (!note.hidden) placeBeside(dot.anchor(), note);
  };

  note.addEventListener("pointerenter", keepOpen, options);
  note.addEventListener("focusin", keepOpen, options);
  note.addEventListener("pointerleave", closeSoon, options);
  note.addEventListener("focusout", closeSoon, options);
  shadow.addEventListener(
    "keydown",
    (event) => {
      if (note.hidden || !(event instanceof KeyboardEvent) || event.key !== "Escape") return;

      event.stopPropagation();
      close();
    },
    options,
  );

  for (const type of ["pointerdown", "click", "keydown"])
    note.addEventListener(
      type,
      (event) => {
        if (!(event instanceof KeyboardEvent) || event.key !== "Escape") event.stopPropagation();
      },
      options,
    );

  window.addEventListener("resize", follow, options);
  shadow.append(note);

  return {
    open(content) {
      const [main, ...others] = content.actions;

      brief = content.brief;
      sentence.setAttribute("role", content.role);
      buttons.replaceChildren(
        ...(main ? [button("note-action note-main", main.label, main.run)] : []),
        ...others.map(({ label, run }) => button("note-action", label, run)),
      );
      buttons.hidden = content.actions.length === 0;
      note.hidden = false;
      sentence.textContent = content.message;
      follow();
      closeSoon();
    },
    follow,
    isOpen: () => !note.hidden,
    close,
    destroy() {
      keepOpen();
      listeners.abort();
      note.remove();
    },
  };
}
