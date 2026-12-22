import type { DotMenuProps } from "../dot/dot-menu-panel";
import type { DotNoteProps } from "../dot/dot-note-panel";
import type { SelectionCardProps } from "../selection/selection-card-panel";

export type PanelView =
  | { panel: "dot-menu"; props: DotMenuProps }
  | { panel: "dot-note"; props: DotNoteProps }
  | { panel: "selection-card"; props: SelectionCardProps };

export interface PanelKit {
  render(root: ShadowRoot, view: PanelView, dark: boolean): void;
  clear(root: ShadowRoot): void;
}

declare global {
  var lambePanels: PanelKit | undefined;
}
