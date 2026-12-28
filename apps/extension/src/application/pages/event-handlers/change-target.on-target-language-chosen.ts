import type { TargetLanguageChosenEvent } from "@lambe/settings/domain/settings-in-use/events/target-language-chosen.event";
import type { ShownPage } from "../ports/shown-page";
import type { PageVisit } from "../sessions/page-visit";

export class ChangeTargetOnTargetLanguageChosen {
  public constructor(
    private readonly visit: PageVisit,
    private readonly page: Pick<ShownPage, "changeTarget">,
  ) {}

  public handle(_changed: TargetLanguageChosenEvent): void {
    this.page.changeTarget(this.visit.target());
  }
}
