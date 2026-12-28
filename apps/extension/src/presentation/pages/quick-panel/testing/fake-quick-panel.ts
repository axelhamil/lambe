import { mock } from "bun:test";
import { Option } from "@lambe/kernel/option";
import type { PageView } from "@lambe/settings/domain/pages/page-view";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { QuickPanelState } from "../quick-panel-state";

const language = (code: string): LanguageCode => LanguageCode.create(code).getValue();

export const PANEL_STATE: QuickPanelState = {
  view: { kind: "original" },
  pageLanguage: Option.some(language("en")),
  target: language("fr"),
  languages: [language("fr"), language("en"), language("de")],
  model: { kind: "ollama", model: "translategemma:12b" },
  mode: { asked: Option.none(), missing: Option.none() },
  menusLeftOut: false,
  autoTranslate: false,
  offersBilingual: true,
  pageView: "translation",
};

export const fakePanelActions = () => ({
  toggleView: mock(() => {}),
  chooseView: mock((_view: PageView) => {}),
  translateTo: mock((_language: LanguageCode) => {}),
  chooseLanguage: mock(() => {}),
  chooseMode: mock(() => {}),
  translateMenus: mock(() => {}),
  autoTranslateSite: mock((_on: boolean) => {}),
  hideOnSite: mock(() => {}),
  retry: mock(() => {}),
  openSettings: mock(() => {}),
  copy: mock(async (_text: string) => true),
});
