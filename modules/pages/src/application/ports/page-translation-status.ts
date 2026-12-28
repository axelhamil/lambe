import type { ViewState } from "@lambe/translation/application/view-state";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";

export type PassagesListener = (waiting: BlockId[]) => void;

export interface PageTranslationStatus {
  state(): ViewState;
  subscribe(listener: (state: ViewState) => void): () => void;
  followPassages(listener: PassagesListener): () => void;
  leavesTextOut(): boolean;
  whenIdle(): Promise<void>;
}
