import type { CurrentSelection } from "../sessions/current-selection";

export class CancelSelectionUseCase {
  public constructor(private readonly current: CurrentSelection) {}

  public execute(): void {
    this.current.close();
  }
}
