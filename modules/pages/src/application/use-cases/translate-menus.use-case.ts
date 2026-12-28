import type { ViewStateStore } from "@lambe/translation/application/view-state";
import type { PageBlocks } from "../sessions/page-blocks";
import type { PageSession } from "../sessions/page-session";

export class TranslateMenusUseCase {
  public constructor(
    private readonly session: PageSession,
    private readonly views: ViewStateStore,
    private readonly blocks: PageBlocks,
  ) {}

  public async execute(): Promise<void> {
    this.blocks.askMenus();

    if (!this.views.isShowingTranslation()) return this.session.showTranslation();

    this.session.resume();
  }
}
