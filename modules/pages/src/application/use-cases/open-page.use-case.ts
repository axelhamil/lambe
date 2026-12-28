import type { ViewStateStore } from "@lambe/translation/application/view-state";
import type { PageOpening } from "../sessions/page-opening";

export class OpenPageUseCase {
  public constructor(
    private readonly opening: PageOpening,
    private readonly views: ViewStateStore,
  ) {}

  public async execute(): Promise<void> {
    const opened = await this.opening.open();

    if (opened.isFailure) this.views.set({ kind: "error", error: opened.getError() });
  }
}
