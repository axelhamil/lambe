import type { UiText } from "../i18n/ui-text";
import { createPanel, PAGE_HOST_CSS } from "../panels/panel";
import type { MenuActions, MenuState } from "./menu-state";
import type { GroundAt } from "./page-ground";
import { opensRight } from "./placement";

export interface DotMenuDeps {
  actions: MenuActions;
  text: UiText;
  groundAt: GroundAt;
  focusDot(): void;
}

export interface DotMenu {
  host: HTMLElement;
  open(anchor: DOMRect, state: MenuState): void;
  close(): void;
  destroy(): void;
}

const MENU_TAG = "lambe-menu";

const KEPT_FROM_PAGE = ["keydown", "pointerdown", "click", "contextmenu"];

export function mountDotMenu({ actions, text, groundAt, focusDot }: DotMenuDeps): DotMenu {
  const host = document.createElement(MENU_TAG);
  const panel = createPanel(host, PAGE_HOST_CSS);
  const listeners = new AbortController();
  const { signal } = listeners;

  const close = (returnFocus: boolean): void => {
    if (!host.isConnected) return;

    panel.hide();
    host.remove();

    if (returnFocus) focusDot();
  };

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
    open(anchor, state) {
      document.documentElement.append(host);
      panel.show(
        {
          panel: "dot-menu",
          props: {
            anchor,
            side: opensRight(anchor) ? "right" : "left",
            state,
            actions,
            text,
            choose(run) {
              close(true);
              run();
            },
            close: () => close(true),
          },
        },
        groundAt(anchor.x + anchor.width / 2, anchor.y + anchor.height / 2).dark,
      );
    },
    close: () => close(true),
    destroy() {
      listeners.abort();
      close(false);
    },
  };
}
