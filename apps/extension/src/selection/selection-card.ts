import type { SelectionView } from "@lambe/translation/application/selection-translation";
import { crossIcon } from "../brand/cross-icon";
import type { NoteAction } from "../dot/dot-note";
import { failureNote } from "../dot/note-content";
import type { GroundAt } from "../dot/page-ground";
import { viewport } from "../dot/placement";
import type { UiText } from "../i18n/ui-text";
import { type Anchor, cardPlace } from "./card-place";

export interface CardSelection {
  language: { code: string; name: string };
  box(): Anchor | undefined;
  replace?(translation: string): Promise<boolean>;
}

export interface SelectionCardDeps {
  text: UiText;
  groundAt: GroundAt;
  copy(text: string): Promise<boolean>;
  retry(): void;
  openSettings(): void;
  onClose(): void;
}

export type CardView = SelectionView | { kind: "notice"; message: string };

export interface SelectionCard {
  open(selection: CardSelection): void;
  render(view: CardView): void;
  close(): void;
  destroy(): void;
}

const COPIED_MS = 2000;

const KEPT_FROM_PAGE = ["pointerdown", "mousedown", "click", "keydown", "keyup", "keypress"];

function middleOfView(): Anchor {
  const { width, height } = viewport();

  return { left: width / 2, top: height / 3, bottom: height / 3 };
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag);

  created.className = className;

  return created;
}

export function mountSelectionCard(shadow: ShadowRoot, deps: SelectionCardDeps): SelectionCard {
  const { text } = deps;
  const listeners = new AbortController();
  const card = element("section", "card");
  const head = element("header", "card-head");
  const title = element("h2", "card-title");
  const body = element("p", "card-text");
  const note = element("p", "card-note");
  const actions = element("div", "card-actions");
  const voice = element("p", "card-voice");
  let selection: CardSelection | undefined;
  let returnTo: Element | null = null;

  const button = (className: string, label: string, run: () => void): HTMLButtonElement => {
    const created = element("button", className);

    created.type = "button";
    created.textContent = label;
    created.addEventListener("click", run);

    return created;
  };

  const say = (message: string): void => {
    voice.textContent = message;
  };

  const showNote = (message: string): void => {
    note.textContent = message;
    note.hidden = message === "";
  };

  const place = (): void => {
    if (selection === undefined) return;

    const anchor = selection.box() ?? middleOfView();
    const { side, left, offset, room } = cardPlace(anchor, card.offsetWidth, viewport());

    card.setAttribute("data-side", side);
    card.style.setProperty("--lambe-card-left", `${left}px`);
    card.style.setProperty("--lambe-card-offset", `${offset}px`);
    card.style.setProperty("--lambe-card-room", `${room}px`);
  };

  const close = (): void => {
    if (selection === undefined) return;

    const focused = card.contains(shadow.activeElement);

    selection = undefined;
    card.hidden = true;
    say("");

    if (focused && returnTo instanceof HTMLElement) returnTo.focus({ preventScroll: true });

    deps.onClose();
  };

  const copy = async (translation: string, pressed: HTMLButtonElement): Promise<void> => {
    if (!(await deps.copy(translation))) {
      showNote(text.translate("card.copyFailed"));
      say(note.textContent);

      return;
    }

    pressed.textContent = text.translate("card.copied");
    say(text.translate("card.copied"));
    window.setTimeout(() => {
      pressed.textContent = text.translate("common.copy");
    }, COPIED_MS);
  };

  const replace = async (translation: string): Promise<void> => {
    const { replace: write } = selection ?? {};

    if (write === undefined) return;

    if (await write(translation)) {
      close();

      return;
    }

    showNote(text.translate("card.replaceFailed"));
    say(note.textContent);
  };

  const textActions = (translation: string, ready: boolean): HTMLButtonElement[] => {
    const canReplace = selection?.replace !== undefined;
    const copyButton = button(canReplace ? "" : "card-main", text.translate("common.copy"), () => {
      void copy(translation, copyButton);
    });
    const buttons = canReplace
      ? [
          button("card-main", text.translate("card.replace"), () => void replace(translation)),
          copyButton,
        ]
      : [copyButton];

    for (const created of buttons) created.disabled = !ready;

    return buttons;
  };

  const showActions = (buttons: HTMLButtonElement[]): void => {
    const hadFocus = actions.contains(shadow.activeElement);

    actions.replaceChildren(...buttons);
    actions.hidden = buttons.length === 0;

    if (hadFocus) card.focus({ preventScroll: true });
  };

  const noteActions = (offered: NoteAction[]): HTMLButtonElement[] =>
    offered.map(({ label, run }, index) => button(index === 0 ? "card-main" : "", label, run));

  const showText = (translation: string, busy: boolean): void => {
    body.hidden = false;
    body.setAttribute("aria-busy", String(busy));

    if (body.textContent !== translation) body.textContent = translation;
  };

  const showMessage = (message: string, offered: NoteAction[]): void => {
    body.hidden = true;
    body.setAttribute("aria-busy", "false");
    showNote(message);
    showActions(noteActions(offered));
    say(message);
  };

  const retry: NoteAction = { label: text.translate("failure.retry"), run: () => deps.retry() };

  const showWriting = (translation: string): void => {
    const first = body.hidden || body.getAttribute("aria-busy") !== "true";

    showText(translation, true);

    if (!first) return;

    showNote("");
    showActions(textActions("", false));
    say(text.translate("card.translating"));
  };

  const showTranslation = (translation: string, untranslated: number): void => {
    showText(translation, false);
    showNote(untranslated > 0 ? text.translate("note.untranslated", `${untranslated}`) : "");
    showActions([
      ...textActions(translation, true),
      ...(untranslated > 0 ? [button("", retry.label, retry.run)] : []),
    ]);
    say(`${translation} ${note.textContent}`);
  };

  const show = (view: CardView): void => {
    switch (view.kind) {
      case "translating":
        showWriting(view.text);
        break;
      case "translated":
        showTranslation(view.text, view.untranslated);
        break;
      case "nothing-to-translate":
        showMessage(text.translate("card.nothing", selection?.language.name ?? ""), []);
        break;
      case "notice":
        showMessage(view.message, []);
        break;
      case "error": {
        const failure = failureNote(view.error, deps, text);

        showMessage(failure.message, failure.actions);
      }
    }
  };

  const dismiss = button("card-close", "", close);

  dismiss.append(crossIcon(document));
  dismiss.setAttribute("aria-label", text.translate("card.close"));
  title.id = "lambe-card-title";
  body.dir = "auto";
  body.setAttribute("data-waiting", text.translate("card.translating"));
  voice.setAttribute("role", "status");
  card.hidden = true;
  card.tabIndex = -1;
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-labelledby", title.id);
  head.append(title, dismiss);
  card.append(head, body, note, actions, voice);
  shadow.append(card);

  window.addEventListener(
    "keydown",
    (event) => {
      if (selection === undefined || event.key !== "Escape" || event.isComposing) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    },
    { capture: true, signal: listeners.signal },
  );
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (!event.composedPath().includes(card)) close();
    },
    { capture: true, signal: listeners.signal },
  );
  window.addEventListener("scroll", place, {
    capture: true,
    passive: true,
    signal: listeners.signal,
  });
  window.addEventListener("resize", place, { signal: listeners.signal });

  for (const type of KEPT_FROM_PAGE)
    card.addEventListener(type, (event) => event.stopPropagation());

  return {
    open(next) {
      close();
      selection = next;
      returnTo = document.activeElement;
      title.textContent = text.translate("card.title", next.language.name);
      body.lang = next.language.code;
      body.textContent = "";
      body.hidden = true;
      showNote("");
      card.hidden = false;
      place();

      const { left, top } = card.getBoundingClientRect();

      card.setAttribute("data-ground", deps.groundAt(left, top).dark ? "dark" : "light");
      card.focus({ preventScroll: true });
    },
    render(view) {
      if (selection !== undefined) show(view);
    },
    close,
    destroy() {
      listeners.abort();
      close();
      card.remove();
    },
  };
}
