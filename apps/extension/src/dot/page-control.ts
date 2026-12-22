import { isShowingTranslation, type ViewState } from "@lambe/translation/application/view-state";
import type { UiText } from "../i18n/ui-text";
import type { DotPlace } from "../settings/dot-place";
import { type MenuActions, type MenuState, mountDotMenu } from "./dot-menu";
import { mountDotNote } from "./dot-note";
import { mountDot } from "./dot-view";
import { failureNote, hiddenNote, untranslatedNote } from "./note-content";
import type { GroundAt } from "./page-ground";
import { followVideoFullscreen } from "./video-fullscreen";

export interface PageControlDeps {
  actions: MenuActions;
  menu(): Omit<MenuState, "untranslated">;
  onReach(): void;
  onToggle(): void;
  onRetranslate(): void;
  onPlace(place: DotPlace): void;
  groundAt: GroundAt;
  text: UiText;
}

export interface PageControl {
  render(state: ViewState, announce: boolean): void;
  show(visible: boolean): void;
  place(place: DotPlace): void;
  remindShortcut(shortcut: string): void;
  destroy(): void;
}

function untranslatedOf(state: ViewState): number {
  return state.kind === "translated" ? (state.untranslated ?? 0) : 0;
}

export function mountPageControl(shadow: ShadowRoot, deps: PageControlDeps): PageControl {
  const { actions, text } = deps;
  const listeners = new AbortController();
  let shown: ViewState = { kind: "original" };

  const click = (): void => {
    if (shown.kind !== "error") deps.onToggle();
    else if (note.isOpen()) note.close();
    else note.open(failureNote(shown.error, actions, text));
  };

  const openMenu = (anchor: DOMRect): void => {
    note.close();
    menu.open(anchor, { ...deps.menu(), untranslated: untranslatedOf(shown) });
  };

  const dot = mountDot(
    shadow,
    {
      onReach: () => {
        if (!isShowingTranslation(shown)) deps.onReach();
      },
      onSingle: click,
      onDouble: () => deps.onRetranslate(),
      onMenu: openMenu,
      onMove: () => note.follow(),
      onPlace: (place) => deps.onPlace(place),
    },
    text,
    deps.groundAt,
  );
  const note = mountDotNote(shadow, text, dot);
  const menu = mountDotMenu(shadow, actions, text);

  const announceState = (previous: ViewState): void => {
    const untranslated = untranslatedOf(shown);

    if (shown.kind === "error") note.open(failureNote(shown.error, actions, text));
    else if (untranslated > 0 && previous.kind === "translating")
      note.open(untranslatedNote(untranslated, actions, text));
  };

  followVideoFullscreen(
    (fullscreen) => shadow.host.toggleAttribute("data-video-fullscreen", fullscreen),
    listeners.signal,
  );

  return {
    render(state, announce) {
      const previous = shown;

      shown = state;
      dot.render(state);

      if (state.kind !== previous.kind || untranslatedOf(state) !== untranslatedOf(previous))
        note.close();

      if (announce) announceState(previous);
    },
    show: (visible) => dot.show(visible),
    place(place) {
      dot.place(place);
      note.follow();
    },
    remindShortcut: (shortcut) => note.open(hiddenNote(shortcut, text)),
    destroy() {
      listeners.abort();
      menu.destroy();
      note.destroy();
      dot.destroy();
    },
  };
}
