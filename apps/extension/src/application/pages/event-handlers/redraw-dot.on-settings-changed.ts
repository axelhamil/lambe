import type { SettingsChangedEvent } from "@lambe/settings/domain/settings-in-use/events/settings-changed.event";
import { dotVisible } from "../page-rules";
import type { PageDot } from "../ports/page-dot";
import type { PageVisit } from "../sessions/page-visit";

export class RedrawDotOnSettingsChanged {
  public constructor(
    private readonly visit: PageVisit,
    private readonly dot: Pick<PageDot, "show" | "refresh">,
  ) {}

  public handle(_changed: SettingsChangedEvent): void {
    this.dot.show(dotVisible(this.visit.rules().unwrap(), this.visit.touched()));
    this.dot.refresh();
  }
}
