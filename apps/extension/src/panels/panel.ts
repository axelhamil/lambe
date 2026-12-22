import { loadPanels } from "./load-panels";
import type { PanelKit, PanelView } from "./panel-kit";

export interface Panel {
  show(view: PanelView, dark: boolean): void;
  hide(): void;
}

export const PAGE_HOST_CSS = `:host {
  all: initial !important;
  position: fixed !important;
  inset: 0 auto auto 0 !important;
  z-index: 2147483646 !important;
}

:host([data-video-fullscreen]) {
  display: none !important;
}`;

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
