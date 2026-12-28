import type { PlayerCaptions } from "../ports/player-captions";

export class TogglePlayerCaptionsUseCase {
  public constructor(private readonly captions: PlayerCaptions) {}

  public execute(): void {
    this.captions.toggle();

    if (this.captions.isShown()) this.captions.warmUp();
  }
}
