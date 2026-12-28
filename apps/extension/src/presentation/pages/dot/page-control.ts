import type { DotPlace } from "@lambe/settings/domain/pages/dot-place";
import { isShowingTranslation, type ViewState } from "@lambe/translation/domain/state/view-state";
import type { UiText } from "../../shell/i18n/ui-text";
import type { GroundAt } from "../../shell/page/page-ground";
import { failureNote, hiddenNote, untranslatedNote } from "../../shell/panels/note-content";
import { mountQuickPanel } from "../quick-panel/quick-panel";
import type { QuickPanelActions, QuickPanelState } from "../quick-panel/quick-panel-state";
import { mountDotNote } from "./dot-note";
import { mountDot } from "./dot-view";
import { followVideoFullscreen } from "./video-fullscreen";

export interface PageControlDeps {
  actions: QuickPanelActions;
  panel(): Omit<QuickPanelState, "view">;
  onOpen(): void;
  onReach(): void;
  onRetranslate(): void;
  onPlace(place: DotPlace): void;
  groundAt: GroundAt;
  text: UiText;
}

export interface PageControl {
  render(state: ViewState, announce: boolean): void;
  show(visible: boolean): void;
  place(place: DotPlace): void;
  refresh(): void;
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
    if (shown.kind !== "error") actions.toggleView();
    else if (note.isOpen()) note.close();
    else note.open(failureNote(shown.error, actions, text));
  };

  const panelState = (): QuickPanelState => ({ ...deps.panel(), view: shown });

  const openPanel = (): void => {
    note.close();
    panel.open(panelState());
    deps.onOpen();
  };

  const refresh = (): void => {
    if (panel.isOpen()) panel.render(panelState());
  };

  const dot = mountDot(
    shadow,
    {
      onReach: () => {
        if (!isShowingTranslation(shown)) deps.onReach();
      },
      onSingle: click,
      onDouble: () => deps.onRetranslate(),
      onMenu: openPanel,
      onMove: () => note.follow(),
      onPlace: (place) => deps.onPlace(place),
    },
    text,
    deps.groundAt,
  );
  const { groundAt } = deps;
  const note = mountDotNote({ text, groundAt, dot, dotHost: shadow.host });
  const panel = mountQuickPanel({ actions, text, groundAt, dot });

  const announceState = (previous: ViewState): void => {
    if (panel.isOpen()) return;

    const untranslated = untranslatedOf(shown);

    if (shown.kind === "error") note.open(failureNote(shown.error, actions, text));
    else if (untranslated > 0 && previous.kind === "translating")
      note.open(untranslatedNote(untranslated, actions, text));
  };

  followVideoFullscreen((fullscreen) => {
    for (const host of [shadow.host, note.host, panel.host])
      host.toggleAttribute("data-video-fullscreen", fullscreen);
  }, listeners.signal);

  return {
    render(state, announce) {
      const previous = shown;

      shown = state;
      dot.render(state);

      if (state.kind !== previous.kind || untranslatedOf(state) !== untranslatedOf(previous))
        note.close();

      refresh();

      if (announce) announceState(previous);
    },
    show: (visible) => dot.show(visible),
    place(place) {
      dot.place(place);
      note.follow();
    },
    refresh,
    remindShortcut: (shortcut) => note.open(hiddenNote(shortcut, text)),
    destroy() {
      listeners.abort();
      panel.destroy();
      note.destroy();
      dot.destroy();
    },
  };
}
