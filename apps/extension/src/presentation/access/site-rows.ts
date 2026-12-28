import { lacksSiteAccess } from "@lambe/access/domain/access-state";
import { hasScheme, siteOriginOf } from "@lambe/access/domain/site-address";
import type { Option } from "@lambe/kernel/option";
import type { SiteRule } from "@lambe/settings/domain/sites/site-rule";
import { hashParam } from "../shell/options-page/section-model";

export interface SiteRow {
  rule: SiteRule;
  permissionMissing: boolean;
}

export function pendingOriginOf(hash: string): Option<string> {
  return hashParam(hash, "origin").filter(hasScheme).flatMap(siteOriginOf);
}

export function siteHost(origin: string): string {
  return new URL(origin).host;
}

export function siteLabel(origin: string): string {
  return new URL(origin).protocol === "http:" ? origin : siteHost(origin);
}

export function siteRows(sites: SiteRule[], granted: string[]): SiteRow[] {
  return sites.map((rule) => ({ rule, permissionMissing: lacksSiteAccess(rule.origin, granted) }));
}
