import type { Option } from "@lambe/kernel/option";
import type { ModelChoice } from "@lambe/settings/domain/models/translation-mode";
import type { PageView } from "@lambe/settings/domain/pages/page-view";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { ShownPage } from "../ports/shown-page";
import type { ModeChoice, ModeView } from "../sessions/mode-choice";
import type { PageVisit } from "../sessions/page-visit";

export interface QuickPanelReading {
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

export function readQuickPanel(
  visit: PageVisit,
  choice: ModeChoice,
  page: Pick<ShownPage, "leavesTextOut">,
): QuickPanelReading {
  const { target, languages, model, siteRule, offersBilingual, pageView } = visit.rules().unwrap();

  return {
    pageLanguage: visit.pageLanguage(),
    target: visit.targetOr(target),
    languages,
    model,
    mode: choice.view(),
    menusLeftOut: page.leavesTextOut(),
    autoTranslate: siteRule.autoTranslate,
    offersBilingual,
    pageView,
  };
}
