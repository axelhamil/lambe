import type { ContentScriptContext } from "wxt/utils/content-script-context";
import type { PageRequests } from "../../application/pages/services/page-requests";
import type { ModeChoice } from "../../application/pages/sessions/mode-choice";
import type { PageVisit } from "../../application/pages/sessions/page-visit";
import { ChooseModeUseCase } from "../../application/pages/use-cases/choose-mode.use-case";
import { ChoosePageViewUseCase } from "../../application/pages/use-cases/choose-page-view.use-case";
import { HideDotUseCase } from "../../application/pages/use-cases/hide-dot.use-case";
import { RetryPageUseCase } from "../../application/pages/use-cases/retry-page.use-case";
import { SwitchSiteTranslationUseCase } from "../../application/pages/use-cases/switch-site-translation.use-case";
import { TogglePageUseCase } from "../../application/pages/use-cases/toggle-page.use-case";
import { TranslatePageMenusUseCase } from "../../application/pages/use-cases/translate-page-menus.use-case";
import { TranslatePageToUseCase } from "../../application/pages/use-cases/translate-page-to.use-case";
import { FixSettingsUseCase } from "../../application/settings/use-cases/fix-settings.use-case";
import { copyText } from "../../infrastructure/dom/copy-text";
import {
  askInstalledModels,
  saveSetting,
  tellWorker,
} from "../../infrastructure/messaging/ask-worker";
import type { QuickPanelActions } from "../../presentation/pages/quick-panel/quick-panel-state";
import { settingsScreen } from "../adapters/settings-screen";
import { run } from "./run";

export interface QuickPanelDeps {
  visit: PageVisit;
  requests: PageRequests;
  choice: ModeChoice;
}

export function quickPanelActions(
  ctx: ContentScriptContext,
  { visit, requests, choice }: QuickPanelDeps,
): QuickPanelActions {
  const { origin } = location;
  const togglePage = new TogglePageUseCase(requests);
  const chooseView = new ChoosePageViewUseCase(requests, saveSetting);
  const translateTo = new TranslatePageToUseCase({ visit, requests, save: saveSetting });
  const translateMenus = new TranslatePageMenusUseCase(requests);
  const retryPage = new RetryPageUseCase(visit, requests);
  const hideDot = new HideDotUseCase({ origin, visit, save: saveSetting });
  const fixSettings = new FixSettingsUseCase(settingsScreen(ctx.signal), () =>
    run(requests.retry(), "Lambë could not retry the page."),
  );
  const switchSite = new SwitchSiteTranslationUseCase({
    origin,
    save: saveSetting,
    allowSite: (site) => tellWorker({ type: "lambe/auto-translate", origin: site }),
  });
  const chooseMode = new ChooseModeUseCase({
    choice,
    save: saveSetting,
    installedModels: askInstalledModels,
    currentModel: () => visit.rules().unwrap().model.model,
  });

  return {
    toggleView: () => run(togglePage.execute(), "Lambë could not toggle the page."),
    chooseView: (view) => run(chooseView.execute(view), "Lambë could not show the translation."),
    translateTo: (language) =>
      run(
        translateTo.execute(language.value),
        "Lambë could not translate the page to this language.",
      ),
    chooseLanguage: () => tellWorker({ type: "lambe/open-options", section: "translation" }),
    autoTranslateSite: (on) =>
      run(switchSite.execute(on), "Lambë could not change the rule of the site."),
    chooseMode: (mode) => run(chooseMode.execute(mode), "Lambë could not change its mode."),
    copy: copyText,
    hideOnSite: () => run(hideDot.execute(), "Lambë could not hide its dot."),
    retry: () => run(retryPage.execute(), "Lambë could not retry the page."),
    translateMenus: () =>
      run(translateMenus.execute(), "Lambë could not translate the menus of the page."),
    openSettings: () => fixSettings.execute(),
  };
}
