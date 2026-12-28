import type { PageOpening } from "../sessions/page-opening";
import type { PageSession } from "../sessions/page-session";

export class ClosePageUseCase {
  public constructor(
    private readonly session: PageSession,
    private readonly opening: PageOpening,
  ) {}

  public execute(): void {
    this.opening.close();
    this.session.showOriginal();
  }
}
