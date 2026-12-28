import { OPTIONAL_HOSTS } from "@lambe/access/domain/hosts";
import { sitePatternOf } from "@lambe/access/domain/patterns/site-pattern";
import { Option } from "@lambe/kernel/option";
import type { Settings } from "@lambe/settings/domain/settings";
import {
  changeSiteRule,
  type SiteRule,
  withSiteRule,
} from "@lambe/settings/domain/sites/site-rule";
import { webOriginOf } from "@lambe/translation/domain/web/web-url";
import { hashParam } from "../section-model";
import {
  type Change,
  grantThenSave,
  type PermissionDeps,
  patternsOf,
  saveThenRelease,
  type ToggleState,
  toggleState,
} from "./permission-change";

export interface SiteRow {
  rule: SiteRule;
  permissionMissing: boolean;
}

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

export function originOf(input: string): Option<string> {
  const trimmed = input.trim();

  if (trimmed === "") return Option.none();

  return webOriginOf(HAS_SCHEME.test(trimmed) ? trimmed : `https://${trimmed}`);
}

export function pendingOriginOf(hash: string): Option<string> {
  return hashParam(hash, "origin")
    .filter((origin) => HAS_SCHEME.test(origin))
    .flatMap(originOf);
}

export function siteHost(origin: string): string {
  return new URL(origin).host;
}

export function siteLabel(origin: string): string {
  return new URL(origin).protocol === "http:" ? origin : siteHost(origin);
}

export function bubbleEverywhereState(settings: Settings, granted: string[]): ToggleState {
  return toggleState(settings.bubbleEverywhere, granted, OPTIONAL_HOSTS);
}

export function dotStaysOnListedSites(settings: Settings): boolean {
  return settings.sites.some((rule) => !rule.hideBubble);
}

export function siteRows(settings: Settings, granted: string[]): SiteRow[] {
  return settings.sites.map((rule) => ({
    rule,
    permissionMissing: toggleState(true, granted, patternsOf(sitePatternOf(rule.origin)))
      .permissionMissing,
  }));
}

export function sitesModel(deps: PermissionDeps) {
  const removeRule = (origin: string): Promise<Change> =>
    saveThenRelease(
      deps,
      (current) => ({
        ...current,
        sites: current.sites.filter((rule) => rule.origin !== origin),
      }),
      patternsOf(sitePatternOf(origin)),
    );

  const setRule = (rule: SiteRule): Promise<Change> => {
    if (!rule.autoTranslate && !rule.hideBubble) return removeRule(rule.origin);

    return grantThenSave(deps, patternsOf(sitePatternOf(rule.origin)), (current) => ({
      ...current,
      sites: withSiteRule(current.sites, rule),
    }));
  };

  const addSite = (origin: string): Promise<Change> =>
    grantThenSave(deps, patternsOf(sitePatternOf(origin)), (current) => ({
      ...current,
      sites: changeSiteRule(current.sites, origin, { autoTranslate: true }),
    }));

  const setBubbleEverywhere = (on: boolean): Promise<Change> => {
    if (on) {
      return grantThenSave(deps, OPTIONAL_HOSTS, (current) => ({
        ...current,
        bubbleEverywhere: true,
      }));
    }

    return saveThenRelease(
      deps,
      (current) => ({ ...current, bubbleEverywhere: false }),
      OPTIONAL_HOSTS,
    );
  };

  return { setBubbleEverywhere, addSite, setRule, removeRule };
}
