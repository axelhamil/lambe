import type { PageOpening } from "../sessions/page-opening";

export class OpenPageUseCase {
  public constructor(private readonly opening: PageOpening) {}

  public async execute(): Promise<void> {
    await this.opening.open();
  }
}
