import { loadPanels } from "../../../infrastructure/messaging/load-panels";
import type { PanelKit, PanelView } from "./panel-kit";

export interface Panel {
  show(view: PanelView, dark: boolean): void;
  hide(): void;
}

const PAGE_HOST_CSS = `:host {
  all: initial !important;
  position: fixed !important;
  inset: 0 auto auto 0 !important;
  z-index: 2147483646 !important;
}

:host([data-video-fullscreen]) {
  display: none !important;
}`;

const KEPT_FROM_PAGE = ["keydown", "keyup", "keypress", "pointerdown", "mousedown", "click"];

export function createPagePanel(tag: string): { host: HTMLElement; panel: Panel } {
  const host = document.createElement(tag);

  for (const type of KEPT_FROM_PAGE)
    host.addEventListener(type, (event) => event.stopPropagation());

  return { host, panel: createPanel(host, PAGE_HOST_CSS) };
}

export function onPressOutside(host: HTMLElement, close: () => void, signal: AbortSignal): void {
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (!event.composedPath().includes(host)) close();
    },
    { capture: true, signal },
  );
}

export function createPanel(host: HTMLElement, hostCss: string): Panel {
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  let wanted: { view: PanelView; dark: boolean } | undefined;

  style.textContent = hostCss;
  shadow.append(style);

  const draw = (kit: PanelKit): void => {
    if (wanted !== undefined) kit.render(shadow, wanted.view, wanted.dark);
  };

  return {
    show(view, dark) {
      wanted = { view, dark };

      if (globalThis.lambePanels !== undefined) {
        draw(globalThis.lambePanels);

        return;
      }

      void loadPanels()
        .then(draw)
        .catch((cause: unknown) => console.error("Lambë could not open its panel.", cause));
    },
    hide() {
      wanted = undefined;
      globalThis.lambePanels?.clear(shadow);
    },
  };
}
