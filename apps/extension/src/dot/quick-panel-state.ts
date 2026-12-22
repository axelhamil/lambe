import type { Option } from "@lambe/kernel/option";
import type { ViewState } from "@lambe/translation/application/view-state";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { PageView } from "../settings/page-view";
import type { ModelChoice, TranslationMode } from "../settings/translation-mode";

export interface QuickPanelActions {
  toggleView(): void;
  chooseView(view: PageView): void;
  translateTo(language: LanguageCode): void;
  chooseLanguage(): void;
  chooseMode(mode: TranslationMode): void;
  translateMenus(): void;
  autoTranslateSite(on: boolean): void;
  hideOnSite(): void;
  retry(): void;
  openSettings(): void;
  copy(text: string): Promise<boolean>;
}

export interface ModeView {
  asked: Option<TranslationMode>;
  missing: Option<TranslationMode>;
}

export interface QuickPanelState {
  view: ViewState;
  pageLanguage: Option<LanguageCode>;
  target: LanguageCode;
  languages: LanguageCode[];
  model: ModelChoice;
  mode: ModeView;
  menusLeftOut: boolean;
  autoTranslate: boolean;
  offersBilingual: boolean;
  pageView: PageView;
}
