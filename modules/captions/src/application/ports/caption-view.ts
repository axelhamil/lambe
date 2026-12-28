import type { Option } from "@lambe/kernel/option";
import type { CaptionViewState } from "../../domain/captions/video-captions.aggregate";
import type { Transcript } from "../../domain/export/transcript";

export interface CaptionView {
  state(): CaptionViewState;
  subscribe(listener: (state: CaptionViewState) => void): () => void;
  transcript(): Option<Transcript>;
  watchTranscript(watcher: () => void): () => void;
  whenIdle(): Promise<void>;
}
