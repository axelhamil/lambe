import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { CaptionPanelView } from "../../presentation/captions/panel/caption-panel-view";
import { TranscriptView } from "../../presentation/captions/transcript/transcript-view";
import { DotNotePanel } from "../../presentation/pages/dot/dot-note-panel";
import { QuickPanelView } from "../../presentation/pages/quick-panel/quick-panel-view";
import { SelectionCardPanel } from "../../presentation/selection/selection-card-panel";
import { Notice } from "../../presentation/shell/panels/notice";
import type { PanelKit, PanelView } from "../../presentation/shell/panels/panel-kit";
import { PortalContainerProvider } from "../../presentation/shell/ui/portal-container";

interface Mounted {
  frame: HTMLElement;
  draw(content: ReactNode): void;
  unmount(): void;
}

function contentOf(view: PanelView): ReactNode {
  switch (view.panel) {
    case "captions":
      return <CaptionPanelView {...view.props} />;
    case "dot-note":
      return <DotNotePanel {...view.props} />;
    case "notice":
      return <Notice {...view.props} />;
    case "quick-panel":
      return <QuickPanelView {...view.props} />;
    case "selection-card":
      return <SelectionCardPanel key={view.props.opening} {...view.props} />;
    case "transcript":
      return <TranscriptView {...view.props} />;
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
      draw: (content) =>
        flushSync(() =>
          root.render(<PortalContainerProvider value={frame}>{content}</PortalContainerProvider>),
        ),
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
