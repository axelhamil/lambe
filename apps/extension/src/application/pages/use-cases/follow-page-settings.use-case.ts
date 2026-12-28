import type { PassageKey } from "@lambe/settings/domain/pages/passage-key";
import type { Settings } from "@lambe/settings/domain/settings";
import { dotVisible, pageNeedsTranslation, pageRulesFor } from "../page-rules";
import type { PageDot } from "../ports/page-dot";
import type { ShownPage } from "../ports/shown-page";
import type { PageRequests } from "../services/page-requests";
import type { ModeChoice } from "../sessions/mode-choice";
import type { PageVisit } from "../sessions/page-visit";

export interface FollowPageSettingsDeps {
  origin: string;
  visit: PageVisit;
  choice: ModeChoice;
  requests: PageRequests;
  page: ShownPage;
  dot: PageDot;
  passageHold: { follow(key: PassageKey): void };
  declaredLanguage(): string;
  shortcut(): Promise<string>;
}

export class FollowPageSettingsUseCase {
  public constructor(private readonly deps: FollowPageSettingsDeps) {}

  public async execute(settings: Settings): Promise<void> {
    const { origin, visit, choice, requests, page, dot, passageHold, declaredLanguage } = this.deps;
    const rules = pageRulesFor(settings, origin);
    const { glossaryChanged, dotJustHidden } = visit.follow(rules);

    page.changeTarget(visit.targetOr(rules.target));
    page.changeView(rules.pageView === "bilingual");
    dot.place(rules.dotPlace);
    passageHold.follow(rules.passageKey);
    dot.show(dotVisible(rules, visit.touched()));

    if (choice.settle(rules.model.model) || glossaryChanged) this.translateAgain();

    dot.refresh();

    const needsTranslation = !visit.touched() && pageNeedsTranslation(rules, declaredLanguage());

    await Promise.all([
      dotJustHidden && this.remindShortcut(),
      needsTranslation && requests.toggle(),
    ]);
  }

  private translateAgain(): void {
    const { page } = this.deps;

    if (page.isTranslated()) page.warmUp();

    page.outdate();
  }

  private async remindShortcut(): Promise<void> {
    this.deps.dot.remindShortcut(await this.deps.shortcut());
  }
}
