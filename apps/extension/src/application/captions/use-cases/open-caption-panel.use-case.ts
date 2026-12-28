import type { CaptionStartChoice } from "../sessions/caption-start-choice";

export class OpenCaptionPanelUseCase {
  public constructor(private readonly choice: CaptionStartChoice) {}

  public execute(): void {
    this.choice.show();
  }
}
