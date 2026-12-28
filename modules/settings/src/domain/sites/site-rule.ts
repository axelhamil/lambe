import { webOriginOf } from "@lambe/translation/domain/web/web-url";
import { z } from "zod/mini";

const originSchema = z.string().check(
  z.refine(
    (value) =>
      webOriginOf(value)
        .filter((origin) => origin === value)
        .isSome(),
    "Site origin must look like https://example.com.",
  ),
);

export const siteRuleSchema = z.object({
  origin: originSchema,
  autoTranslate: z.boolean(),
  hideBubble: z.boolean(),
});

export type SiteRule = z.output<typeof siteRuleSchema>;

export function siteRuleOf(sites: SiteRule[], origin: string): SiteRule {
  return (
    sites.find((rule) => rule.origin === origin) ?? {
      origin,
      autoTranslate: false,
      hideBubble: false,
    }
  );
}

export function changeSiteRule(
  sites: SiteRule[],
  origin: string,
  change: Partial<SiteRule>,
): SiteRule[] {
  return withSiteRule(sites, { ...siteRuleOf(sites, origin), ...change });
}

export function withSiteRule(sites: SiteRule[], rule: SiteRule): SiteRule[] {
  const others = sites.filter((existing) => existing.origin !== rule.origin);

  if (!rule.autoTranslate && !rule.hideBubble) return others;

  return [...others, rule];
}

export function dotStaysOnListedSites(sites: SiteRule[]): boolean {
  return sites.some((rule) => !rule.hideBubble);
}
