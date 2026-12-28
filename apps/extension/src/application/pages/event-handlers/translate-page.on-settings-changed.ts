import type { SettingsChangedEvent } from "@lambe/settings/domain/settings-in-use/events/settings-changed.event";
import { pageNeedsTranslation } from "../page-rules";
import type { PageRequests } from "../services/page-requests";
import type { PageVisit } from "../sessions/page-visit";

export class TranslatePageOnSettingsChanged {
  public constructor(
    private readonly visit: PageVisit,
    private readonly requests: PageRequests,
    private readonly declaredLanguage: () => string,
  ) {}

  public async handle(_changed: SettingsChangedEvent): Promise<void> {
    if (this.visit.touched()) return;

    if (pageNeedsTranslation(this.visit.rules().unwrap(), this.declaredLanguage()))
      await this.requests.toggle();
  }
}
