import type { NoticeProps } from "./notice";

/** Each feature adds its own panel here, next to the props of its view. */
export interface PanelProps {
  notice: NoticeProps;
}

export type PanelView = {
  [Name in keyof PanelProps]: { panel: Name; props: PanelProps[Name] };
}[keyof PanelProps];

export interface PanelKit {
  render(root: ShadowRoot, view: PanelView, dark: boolean): void;
  clear(root: ShadowRoot): void;
}

declare global {
  var lambePanels: PanelKit | undefined;
}
