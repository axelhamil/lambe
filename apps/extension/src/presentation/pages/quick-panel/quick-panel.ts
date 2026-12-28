import type { UiText } from "../../shell/i18n/ui-text";
import { type GroundAt, isDarkUnder } from "../../shell/page/page-ground";
import { createPagePanel, onPressOutside } from "../../shell/panels/panel";
import { keepTabInside } from "../../shell/ui/tab-stops";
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

export function mountQuickPanel({ actions, text, groundAt, dot }: QuickPanelDeps): QuickPanel {
  const { host, panel } = createPagePanel(PANEL_TAG);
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

  keepTabInside(host, () => close(true));
  host.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });

  onPressOutside(host, () => close(false), signal);
  window.addEventListener("resize", () => close(false), { signal });

  return {
    host,
    open(state) {
      dark = isDarkUnder(dot.anchor(), groundAt);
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
