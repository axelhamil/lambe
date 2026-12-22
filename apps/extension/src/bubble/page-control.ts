import type { ViewState } from "@lambe/translation/application/view-state";
import type { UiText } from "../i18n/ui-text";
import { type MenuActions, type MenuState, mountBubbleMenu } from "./bubble-menu";
import { mountBubbleNote, type NoteContent } from "./bubble-note";
import { mountBubble } from "./bubble-view";
import { failureNote, untranslatedNote } from "./note-content";

export interface PageControlDeps {
  actions: MenuActions;
  menu(): Omit<MenuState, "untranslated">;
  onToggle(): void;
  onRetranslate(): void;
  text: UiText;
}

export interface PageControl {
  render(state: ViewState, announce: boolean): void;
  destroy(): void;
}

function untranslatedOf(state: ViewState): number {
  return state.kind === "translated" ? (state.untranslated ?? 0) : 0;
}

export function mountPageControl(shadow: ShadowRoot, deps: PageControlDeps): PageControl {
  const { actions, text } = deps;
  let shown: ViewState = { kind: "original" };

  const showNote = (content: NoteContent): void => note.open(bubble.anchor(), content);

  const click = (): void => {
    if (shown.kind !== "error") deps.onToggle();
    else if (note.isOpen()) note.close();
    else showNote(failureNote(shown.error, actions, text));
  };

  const openMenu = (anchor: DOMRect): void => {
    note.close();
    menu.open(anchor, { ...deps.menu(), untranslated: untranslatedOf(shown) });
  };

  const bubble = mountBubble(
    shadow,
    { onSingle: click, onDouble: () => deps.onRetranslate(), onMenu: openMenu },
    text,
  );
  const note = mountBubbleNote(shadow, text, () => bubble.focus());
  const menu = mountBubbleMenu(shadow, actions, text);

  const announceState = (previous: ViewState): void => {
    const untranslated = untranslatedOf(shown);

    if (shown.kind === "error") showNote(failureNote(shown.error, actions, text));
    else if (untranslated > 0 && previous.kind === "translating")
      showNote(untranslatedNote(untranslated, actions, text));
  };

  return {
    render(state, announce) {
      const previous = shown;

      shown = state;
      bubble.render(state);

      if (state.kind !== previous.kind || untranslatedOf(state) !== untranslatedOf(previous))
        note.close();

      if (announce) announceState(previous);
    },
    destroy() {
      menu.destroy();
      note.destroy();
      bubble.destroy();
    },
  };
}
