import type { ViewStateStore } from "@lambe/translation/application/view-state";
import type { PageSession } from "../sessions/page-session";

export class TogglePageTranslationUseCase {
  public constructor(
    private readonly session: PageSession,
    private readonly views: ViewStateStore,
  ) {}

  public async execute(): Promise<void> {
    if (this.views.isShowingTranslation()) return this.session.showOriginal();

    return this.session.showTranslation();
  }
}
