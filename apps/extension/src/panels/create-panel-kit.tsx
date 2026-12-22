import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { SelectionCardPanel } from "../selection/selection-card-panel";
import type { PanelKit, PanelView } from "./panel-kit";

interface Mounted {
  frame: HTMLElement;
  draw(content: ReactNode): void;
  unmount(): void;
}

function contentOf(view: PanelView): ReactNode {
  switch (view.panel) {
    case "selection-card":
      return <SelectionCardPanel key={view.props.opening} {...view.props} />;
  }
}

export function createPanelKit(css: string): PanelKit {
  const sheet = new CSSStyleSheet();
  const mounted = new WeakMap<ShadowRoot, Mounted>();

  sheet.replaceSync(css);

  const mount = (shadow: ShadowRoot): Mounted => {
    const frame = document.createElement("div");
    const root = createRoot(frame);

    frame.setAttribute("data-panel", "");
    shadow.adoptedStyleSheets.push(sheet);
    shadow.append(frame);

    return {
      frame,
      draw: (content) => flushSync(() => root.render(content)),
      unmount() {
        root.unmount();
        frame.remove();
        shadow.adoptedStyleSheets = shadow.adoptedStyleSheets.filter((used) => used !== sheet);
      },
    };
  };

  return {
    render(shadow, view, dark) {
      const panel = mounted.get(shadow) ?? mount(shadow);

      mounted.set(shadow, panel);
      panel.frame.classList.toggle("dark", dark);
      panel.draw(contentOf(view));
    },
    clear(shadow) {
      mounted.get(shadow)?.unmount();
      mounted.delete(shadow);
    },
  };
}
