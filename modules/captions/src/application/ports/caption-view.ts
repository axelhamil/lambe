import type { Option } from "@lambe/kernel/option";
import type { Transcript } from "../../domain/export/transcript";
import type { CaptionViewState } from "../caption-view-state";

export interface CaptionView {
  state(): CaptionViewState;
  subscribe(listener: (state: CaptionViewState) => void): () => void;
  transcript(): Option<Transcript>;
  watchTranscript(watcher: () => void): () => void;
  whenIdle(): Promise<void>;
}
