import type { SaveSetting } from "../../settings/ports/save-setting";

export interface SwitchSiteTranslationDeps {
  origin: string;
  save: SaveSetting;
  allowSite(origin: string): void;
}

export class SwitchSiteTranslationUseCase {
  public constructor(private readonly deps: SwitchSiteTranslationDeps) {}

  public async execute(isOn: boolean): Promise<void> {
    const { origin, save, allowSite } = this.deps;

    if (isOn) allowSite(origin);
    else await save({ kind: "site-rule", origin, rule: { autoTranslate: false } });
  }
}
