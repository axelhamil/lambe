import type { PlayerCaptions } from "../ports/player-captions";

export class RetryPlayerCaptionsUseCase {
  public constructor(private readonly captions: PlayerCaptions) {}

  public execute(): void {
    if (this.captions.retry()) this.captions.warmUp();
  }
}
