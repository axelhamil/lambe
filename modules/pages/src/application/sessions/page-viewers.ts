import type { ViewState } from "@lambe/translation/domain/state/view-state";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";

type StateListener = (state: ViewState) => void;

export class PageViewers {
  private readonly listeners = new Set<StateListener>();

  public constructor(private readonly page: PageTranslation) {}

  public follow(listener: StateListener): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  public tellState(): void {
    for (const listener of this.listeners) listener(this.page.state());
  }
}
