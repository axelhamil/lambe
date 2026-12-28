import type { CurrentSelection } from "../sessions/current-selection";

export class RetrySelectionUseCase {
  public constructor(private readonly current: CurrentSelection) {}

  public async execute(): Promise<void> {
    await this.current.restart();
  }
}
