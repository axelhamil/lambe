import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { QuickPanelActions } from "../dot/quick-panel-state";
import type { AutoTranslateMessage } from "../messaging/auto-translate.contract";
import type { OpenOptionsMessage } from "../messaging/open-options.contract";
import type { PageView } from "../settings/page-view";
import { withRecentTarget } from "../settings/recent-targets";
import type { Settings } from "../settings/settings";
import type { SettingsStore } from "../settings/settings-store";
import { type SiteRule, siteRuleOf, withSiteRule } from "../settings/site-rule";

interface SiteActionDeps {
  origin: string;
  settings: SettingsStore;
  translateWith(language: LanguageCode): void;
  sendToWorker(message: OpenOptionsMessage | AutoTranslateMessage): void;
}

export interface SiteActions
  extends Pick<
    QuickPanelActions,
    "translateTo" | "autoTranslateSite" | "hideOnSite" | "chooseLanguage"
  > {
  useModel(model: string): Promise<boolean>;
  useView(pageView: PageView): Promise<boolean>;
}

export function siteActions(deps: SiteActionDeps): SiteActions {
  const save = async (
    change: (current: Settings) => Settings,
    failure: string,
  ): Promise<boolean> => {
    try {
      const saved = await deps.settings.update(change);

      if (saved.isFailure) console.warn(failure, saved.getError().code);

      return saved.isSuccess;
    } catch (cause) {
      console.error(failure, cause);

      return false;
    }
  };

  const saveRule = (change: Partial<SiteRule>, failure: string): void => {
    void save(
      (current) => ({
        ...current,
        sites: withSiteRule(current.sites, {
          ...siteRuleOf(current.sites, deps.origin),
          ...change,
        }),
      }),
      failure,
    );
  };

  return {
    translateTo(language) {
      deps.translateWith(language);
      void save(
        (current) => ({
          ...current,
          recentTargets: withRecentTarget(current.recentTargets, language.value),
        }),
        "Lambë could not remember the language.",
      );
    },
    autoTranslateSite(on) {
      if (on) deps.sendToWorker({ type: "lambe/auto-translate", origin: deps.origin });
      else saveRule({ autoTranslate: false }, "Lambë could not change this site.");
    },
    hideOnSite() {
      saveRule({ hideBubble: true }, "Lambë could not hide its dot on this site.");
    },
    chooseLanguage() {
      deps.sendToWorker({ type: "lambe/open-options", section: "translation" });
    },
    useModel: (model) =>
      save(
        (current) => ({ ...current, provider: { ...current.provider, model } }),
        "Lambë could not change its mode.",
      ),
    useView: (pageView) =>
      save((current) => ({ ...current, pageView }), "Lambë could not keep the view."),
  };
}
