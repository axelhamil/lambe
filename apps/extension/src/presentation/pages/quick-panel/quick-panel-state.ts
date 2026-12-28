import type { TranslationMode } from "@lambe/settings/domain/models/translation-mode";
import type { PageView } from "@lambe/settings/domain/pages/page-view";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { ViewState } from "@lambe/translation/domain/state/view-state";
import type { QuickPanelReading } from "../../../application/pages/queries/read-quick-panel";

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

export interface QuickPanelState extends QuickPanelReading {
  view: ViewState;
}
