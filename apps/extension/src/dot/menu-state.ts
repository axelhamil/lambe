import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { SiteRule } from "../settings/site-rule";

export interface MenuActions {
  translateTo(language: LanguageCode): void;
  autoTranslateSite(): void;
  hideOnSite(): void;
  retry(): void;
  translateMenus(): void;
  chooseLanguage(): void;
  openSettings(): void;
}

export interface MenuState {
  origin: string;
  siteRule: SiteRule;
  languages: LanguageCode[];
  untranslated: number;
  menusLeftOut: boolean;
}
