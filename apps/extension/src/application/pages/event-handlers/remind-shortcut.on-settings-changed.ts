import type { SettingsChangedEvent } from "@lambe/settings/domain/settings-in-use/events/settings-changed.event";
import type { PageDot } from "../ports/page-dot";
import type { PageVisit } from "../sessions/page-visit";

export class RemindShortcutOnSettingsChanged {
  public constructor(
    private readonly visit: PageVisit,
    private readonly dot: Pick<PageDot, "remindShortcut">,
    private readonly shortcut: () => Promise<string>,
  ) {}

  public async handle(_changed: SettingsChangedEvent): Promise<void> {
    if (!this.visit.finishesHidingDot()) return;

    this.dot.remindShortcut(await this.shortcut());
  }
}
