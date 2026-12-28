import type { TrackAcquisition } from "../services/track-acquisition";
import type { TrackTranslation } from "../sessions/track-translation";

export class TranslateWholeVideoUseCase {
  public constructor(
    private readonly acquisition: TrackAcquisition,
    private readonly translation: TrackTranslation,
  ) {}

  public execute(): void {
    this.acquisition.retry();
    this.translation.askWhole();
  }
}
