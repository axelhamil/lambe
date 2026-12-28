import type { PlayerCaptions } from "../ports/player-captions";

export class TogglePlayerCaptionsUseCase {
  public constructor(private readonly captions: PlayerCaptions) {}

  public async execute(): Promise<void> {
    const toggled = this.captions.toggle();

    if (this.captions.isShown()) this.captions.warmUp();

    await toggled;
  }
}
