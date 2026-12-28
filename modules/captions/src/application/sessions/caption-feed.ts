import type {
  CaptionViewState,
  VideoCaptions,
} from "../../domain/captions/video-captions.aggregate";
import type { CaptionDisplay } from "../ports/caption-display";

type StateListener = (state: CaptionViewState) => void;

export class CaptionFeed {
  private readonly stateListeners = new Set<StateListener>();
  private readonly transcriptWatchers = new Set<() => void>();
  private told: CaptionViewState;

  public constructor(
    private readonly captions: VideoCaptions,
    private readonly display: CaptionDisplay,
  ) {
    this.told = captions.state();
  }

  public subscribe(listener: StateListener): () => void {
    this.stateListeners.add(listener);

    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public watchTranscript(watcher: () => void): () => void {
    this.transcriptWatchers.add(watcher);

    return () => {
      this.transcriptWatchers.delete(watcher);
    };
  }

  public tellState(): void {
    const state = this.captions.state();

    if (state === this.told) return;

    this.told = state;

    for (const listener of this.stateListeners) listener(state);
  }

  public tellTranscript(): void {
    for (const watcher of this.transcriptWatchers) watcher();
  }

  public show(): void {
    const track = this.captions.openTrack();

    if (track.isNone()) return;

    this.display.update(track.unwrap().shownLines());
    this.tellTranscript();
  }

  public clear(): void {
    this.display.clear();
    this.tellTranscript();
  }
}
