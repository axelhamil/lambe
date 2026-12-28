import type { CaptionSession } from "../sessions/caption-session";

export class CloseCaptionsUseCase {
  public constructor(private readonly session: CaptionSession) {}

  public execute(): void {
    this.session.turnOff({ restoreCaptions: true });
  }
}
