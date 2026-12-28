import type { TargetLanguageChangedEvent } from "@lambe/settings/domain/settings-in-use/events/target-language-changed.event";
import type { ShownPage } from "../ports/shown-page";
import type { PageVisit } from "../sessions/page-visit";

export class ChangeTargetOnTargetLanguageChanged {
  public constructor(
    private readonly visit: PageVisit,
    private readonly page: Pick<ShownPage, "changeTarget">,
  ) {}

  public handle(_changed: TargetLanguageChangedEvent): void {
    this.page.changeTarget(this.visit.target());
  }
}
