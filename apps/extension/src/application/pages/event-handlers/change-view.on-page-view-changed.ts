import type { PageViewChangedEvent } from "@lambe/settings/domain/settings-in-use/events/page-view-changed.event";
import type { ShownPage } from "../ports/shown-page";
import type { PageVisit } from "../sessions/page-visit";

export class ChangeViewOnPageViewChanged {
  public constructor(
    private readonly visit: PageVisit,
    private readonly page: Pick<ShownPage, "changeView">,
  ) {}

  public handle(_changed: PageViewChangedEvent): void {
    this.page.changeView(this.visit.rules().unwrap().pageView === "bilingual");
  }
}
