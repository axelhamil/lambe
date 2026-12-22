import type { UiText } from "../i18n/ui-text";
import { createPanel, PAGE_HOST_CSS } from "../panels/panel";
import { cycleTabStops } from "../ui/tab-stops";
import type { GroundAt } from "./page-ground";
import type { QuickPanelActions, QuickPanelState } from "./quick-panel-state";

export interface QuickPanelDeps {
  actions: QuickPanelActions;
  text: UiText;
  groundAt: GroundAt;
  dot: { anchor(): DOMRect; focus(): void };
}

export interface QuickPanel {
  host: HTMLElement;
  open(state: QuickPanelState): void;
  render(state: QuickPanelState): void;
  isOpen(): boolean;
  destroy(): void;
}

const PANEL_TAG = "lambe-panel";

const KEPT_FROM_PAGE = ["keydown", "keyup", "keypress", "pointerdown", "mousedown", "click"];

export function mountQuickPanel({ actions, text, groundAt, dot }: QuickPanelDeps): QuickPanel {
  const host = document.createElement(PANEL_TAG);
  const panel = createPanel(host, PAGE_HOST_CSS);
  const listeners = new AbortController();
  const { signal } = listeners;
  let dark = false;

  const close = (returnFocus: boolean): void => {
    if (!host.isConnected) return;

    panel.hide();
    host.remove();

    if (returnFocus) dot.focus();
  };

  const leaveWith = (run: () => void) => (): void => {
    close(true);
    run();
  };

  const leaving: QuickPanelActions = {
    ...actions,
    chooseLanguage: leaveWith(actions.chooseLanguage),
    hideOnSite: leaveWith(actions.hideOnSite),
    openSettings: leaveWith(actions.openSettings),
  };

  const render = (state: QuickPanelState): void => {
    if (!host.isConnected) return;

    panel.show(
      {
        panel: "quick-panel",
        props: { state, actions: leaving, text, anchor: dot.anchor },
      },
      dark,
    );
  };

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || (event.key !== "Escape" && event.key !== "Tab")) return;

    event.preventDefault();

    if (event.key === "Escape") close(true);
    else if (host.shadowRoot !== null) cycleTabStops(host.shadowRoot, event.shiftKey);
  };

  host.addEventListener("keydown", onKeydown);
  host.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });

  for (const type of KEPT_FROM_PAGE)
    host.addEventListener(type, (event) => event.stopPropagation());

  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!event.composedPath().includes(host)) close(false);
    },
    { capture: true, signal },
  );
  window.addEventListener("resize", () => close(false), { signal });

  return {
    host,
    open(state) {
      const { x, y, width, height } = dot.anchor();

      dark = groundAt(x + width / 2, y + height / 2).dark;
      document.documentElement.append(host);
      render(state);
    },
    render,
    isOpen: () => host.isConnected,
    destroy() {
      listeners.abort();
      close(false);
    },
  };
}
