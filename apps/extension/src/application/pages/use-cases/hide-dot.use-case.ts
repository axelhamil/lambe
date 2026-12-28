import type { SaveSetting } from "../../settings/ports/save-setting";
import type { PageVisit } from "../sessions/page-visit";

export interface HideDotDeps {
  origin: string;
  visit: PageVisit;
  save: SaveSetting;
}

export class HideDotUseCase {
  public constructor(private readonly deps: HideDotDeps) {}

  public async execute(): Promise<void> {
    const { origin, visit, save } = this.deps;

    visit.hideDot();
    await save({ kind: "site-rule", origin, rule: { hideBubble: true } });
  }
}
