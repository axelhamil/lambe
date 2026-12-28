import type { TrackTranslation } from "../sessions/track-translation";

export class StopWholeVideoUseCase {
  public constructor(private readonly translation: TrackTranslation) {}

  public execute(): void {
    this.translation.stopWhole();
  }
}
