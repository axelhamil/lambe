import { glossaryFor, glossaryIdOf } from "@lambe/translation/domain/glossary/glossary";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { isConsented } from "../activation/consent-gate";
import { toRuntimeConfig } from "../config/runtime-config";
import type { DotPlace } from "../settings/dot-place";
import { DEFAULT_PAGE_VIEW, type PageView } from "../settings/page-view";
import type { PassageKey } from "../settings/passage-key";
import { menuLanguages } from "../settings/recent-targets";
import type { Settings } from "../settings/settings";
import type { SettingsStore } from "../settings/settings-store";
import { type SiteRule, siteRuleOf } from "../settings/site-rule";
import type { ModelChoice } from "../settings/translation-mode";
import { followSettings } from "./follow-settings";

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
