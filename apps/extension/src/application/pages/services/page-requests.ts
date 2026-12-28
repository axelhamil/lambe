import type { ConsentGate } from "@lambe/access/application/services/consent-gate";
import type { SettingsScreen } from "../../settings/ports/settings-screen";
import type { ShownPage } from "../ports/shown-page";
import type { PageVisit } from "../sessions/page-visit";

type PageAction = (page: ShownPage) => Promise<void>;

export interface PageRequestsDeps {
  visit: PageVisit;
  page: Promise<ShownPage>;
  consent: Pick<ConsentGate, "isOpen">;
  settings: Pick<SettingsScreen, "open">;
}

export class PageRequests {
  public constructor(private readonly deps: PageRequestsDeps) {}

  public async withConsent(action: () => Promise<void>): Promise<void> {
    this.deps.visit.ask();

    if (await this.deps.consent.isOpen()) await action();
    else this.deps.settings.open();
  }

  public async translate(action: PageAction): Promise<void> {
    this.deps.visit.touch();

    const page = await this.deps.page;

    page.warmUp();
    await action(page);
  }

  public toggle(): Promise<void> {
    return this.translate((page) => page.toggle());
  }

  public async show(): Promise<void> {
    const page = await this.deps.page;

    if (!page.isTranslated()) await this.toggle();
  }

  public async retry(): Promise<void> {
    const page = await this.deps.page;

    if (page.isOriginal()) return;

    page.warmUp();
    await page.retry();
  }
}
