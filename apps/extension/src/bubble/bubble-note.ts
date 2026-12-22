import type { UiText } from "../i18n/ui-text";
import { viewport } from "./bubble-view";
import { menuPosition } from "./placement";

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

export interface BubbleNote {
  open(anchor: DOMRect, content: NoteContent): void;
  isOpen(): boolean;
  close(): void;
  destroy(): void;
}

export const BRIEF_MS = 8000;

export function mountBubbleNote(
  shadow: ShadowRoot,
  text: UiText,
  returnFocus: () => void,
): BubbleNote {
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
  note.append(sentence, buttons);

  const keepOpen = (): void => window.clearTimeout(closing);

  const close = (): void => {
    if (note.hidden) return;

    const focused = note.contains(shadow.activeElement);

    keepOpen();
    note.hidden = true;
    sentence.replaceChildren();

    if (focused) returnFocus();
  };

  const closeSoon = (): void => {
    keepOpen();

    if (brief) closing = window.setTimeout(close, BRIEF_MS);
  };

  const button = (className: string, { label, run }: NoteAction): HTMLButtonElement => {
    const created = document.createElement("button");

    created.type = "button";
    created.className = className;
    created.textContent = label;
    created.addEventListener("click", () => {
      close();
      run();
    });

    return created;
  };

  const place = (anchor: DOMRect): void => {
    const position = menuPosition(anchor, note.getBoundingClientRect(), viewport());

    note.style.setProperty("--lambe-note-left", `${position.left}px`);
    note.style.setProperty("--lambe-note-top", `${position.top}px`);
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

  shadow.append(note);

  return {
    open(anchor, content) {
      const [main, ...others] = content.actions;

      brief = content.brief;
      sentence.setAttribute("role", content.role);
      buttons.replaceChildren(
        ...(main ? [button("note-action note-main", main)] : []),
        ...others.map((action) => button("note-action", action)),
        button("note-action", { label: text.translate("note.close"), run: () => undefined }),
      );
      note.hidden = false;
      sentence.textContent = content.message;
      place(anchor);
      closeSoon();
    },
    isOpen: () => !note.hidden,
    close,
    destroy() {
      keepOpen();
      listeners.abort();
      note.remove();
    },
  };
}
