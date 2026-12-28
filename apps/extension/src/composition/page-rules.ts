import { glossaryFor, glossaryIdOf } from "@lambe/batches/domain/glossary/glossary";
import { isConsented } from "@lambe/settings/domain/consent";
import { menuLanguages } from "@lambe/settings/domain/languages/recent-targets";
import type { ModelChoice } from "@lambe/settings/domain/models/translation-mode";
import type { DotPlace } from "@lambe/settings/domain/pages/dot-place";
import { DEFAULT_PAGE_VIEW, type PageView } from "@lambe/settings/domain/pages/page-view";
import type { PassageKey } from "@lambe/settings/domain/pages/passage-key";
import type { Settings } from "@lambe/settings/domain/settings";
import { type SiteRule, siteRuleOf } from "@lambe/settings/domain/sites/site-rule";
import type { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { toRuntimeConfig } from "../application/runtime-config";
import { followSettings } from "../infrastructure/chrome/follow-settings";

export interface PageRules {
  hideBubble: boolean;
  bubbleAllowed: boolean;
  autoTranslate: boolean;
  target: LanguageCode;
  dotPlace: DotPlace;
  passageKey: PassageKey;
  offersBilingual: boolean;
  pageView: PageView;
  siteRule: SiteRule;
  model: ModelChoice;
  languages: LanguageCode[];
  glossaryIdIn(target: LanguageCode): string;
}

const YOUTUBE_HOST = /(?:^|\.)youtube(?:-nocookie)?\.com$/;

const isYoutube = (origin: string): boolean => YOUTUBE_HOST.test(URL.parse(origin)?.hostname ?? "");

export function pageRulesFor(settings: Settings, origin: string): PageRules {
  const rule = siteRuleOf(settings.sites, origin);
  const target = toRuntimeConfig(settings).target;
  const offersBilingual = !isYoutube(origin);

  return {
    hideBubble: rule.hideBubble,
    bubbleAllowed:
      settings.bubbleEverywhere || settings.sites.some((site) => site.origin === origin),
    autoTranslate: rule.autoTranslate && isConsented(settings),
    target,
    dotPlace: settings.dotPlace,
    passageKey: settings.passageKey,
    offersBilingual,
    pageView: offersBilingual ? settings.pageView : DEFAULT_PAGE_VIEW,
    siteRule: rule,
    model: { kind: settings.provider.kind, model: settings.provider.model },
    languages: menuLanguages(target.value, settings.recentTargets),
    glossaryIdIn: (language) =>
      glossaryIdOf(glossaryFor(settings.glossary, URL.parse(origin)?.host ?? "", language)),
  };
}

export function dotVisible(rules: PageRules, activated: boolean): boolean {
  return !rules.hideBubble && (rules.bubbleAllowed || activated);
}

export function pageNeedsTranslation(rules: PageRules, pageLanguage: string): boolean {
  if (!rules.autoTranslate) return false;

  return LanguageCode.create(pageLanguage).match({
    ok: (language) => !language.sharesPrimarySubtagWith(rules.target),
    fail: () => true,
  });
}

export async function followPageRules(
  store: SettingsStore,
  origin: string,
  listener: (rules: PageRules) => void,
): Promise<() => void> {
  return followSettings(store, (settings) => listener(pageRulesFor(settings, origin)));
}
