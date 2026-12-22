import type { SelectionCardProps } from "../selection/selection-card-panel";

export type PanelView = { panel: "selection-card"; props: SelectionCardProps };

export interface PanelKit {
  render(root: ShadowRoot, view: PanelView, dark: boolean): void;
  clear(root: ShadowRoot): void;
}

declare global {
  var lambePanels: PanelKit | undefined;
}
