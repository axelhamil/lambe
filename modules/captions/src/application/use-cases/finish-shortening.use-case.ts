import type { TrackTranslation } from "../sessions/track-translation";

export class FinishShorteningUseCase {
  public constructor(private readonly translation: TrackTranslation) {}

  public execute(): void {
    this.translation.settle();
  }
}
