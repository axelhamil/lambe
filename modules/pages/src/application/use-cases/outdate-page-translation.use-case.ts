import type { PageSession } from "../sessions/page-session";

export class OutdatePageTranslationUseCase {
  public constructor(private readonly session: PageSession) {}

  public execute(): void {
    this.session.outdate();
  }
}
