import type { TrackAcquisition } from "../services/track-acquisition";

export class RetryCaptionsUseCase {
  public constructor(private readonly acquisition: TrackAcquisition) {}

  public execute(): boolean {
    return this.acquisition.retry();
  }
}
