import type { DotMenuProps } from "../dot/dot-menu-panel";
import type { DotNoteProps } from "../dot/dot-note-panel";
import type { SelectionCardProps } from "../selection/selection-card-panel";
import type { CaptionPanelViewProps } from "../youtube/caption-panel-view";
import type { TranscriptViewProps } from "../youtube/transcript/transcript-view";
import type { NoticeProps } from "./notice";

export type PanelView =
  | { panel: "captions"; props: CaptionPanelViewProps }
  | { panel: "dot-menu"; props: DotMenuProps }
  | { panel: "dot-note"; props: DotNoteProps }
  | { panel: "notice"; props: NoticeProps }
  | { panel: "selection-card"; props: SelectionCardProps }
  | { panel: "transcript"; props: TranscriptViewProps };

export interface PanelKit {
  render(root: ShadowRoot, view: PanelView, dark: boolean): void;
  clear(root: ShadowRoot): void;
}

declare global {
  var lambePanels: PanelKit | undefined;
}
