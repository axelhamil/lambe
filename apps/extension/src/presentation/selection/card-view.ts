import type { SelectionView } from "@lambe/selection/domain/selection-translation/selection-view";

export type CardView =
  SelectionView | { kind: "notice"; message: string } | { kind: "not-replaced"; text: string };

export interface CardLanguage {
  code: string;
  name: string;
}
