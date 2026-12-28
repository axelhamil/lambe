import { mock } from "bun:test";
import { Result } from "@lambe/kernel/result";
import type { AccessNeeds, SiteNeeds } from "../../domain/access-needs";
import { needsWith } from "../../domain/testing/needs-with";
import type { AccessChange, AccessRules, RulesProblem } from "../ports/access-rules";

function sitesWith(
  sites: SiteNeeds[],
  origin: string,
  rule: Partial<Omit<SiteNeeds, "origin">>,
): SiteNeeds[] {
  const known = sites.find((site) => site.origin === origin);
  const next = { origin, autoTranslate: false, hideBubble: false, ...known, ...rule };
  const others = sites.filter((site) => site.origin !== origin);

  return next.autoTranslate || next.hideBubble ? [...others, next] : others;
}

function applied(needs: AccessNeeds, change: AccessChange): AccessNeeds {
  switch (change.kind) {
    case "dot-everywhere":
      return { ...needs, bubbleEverywhere: change.on };
    case "youtube":
      return { ...needs, youtube: change.on };
    case "consent-given":
      return { ...needs, consentAt: change.at };
    case "site-rule":
      return { ...needs, sites: sitesWith(needs.sites, change.origin, change.rule) };
  }
}

export function fakeAccessRules(initial: Partial<AccessNeeds> = {}) {
  let needs = needsWith(initial);

  const change = mock(async (next: AccessChange) => {
    needs = applied(needs, next);

    return Result.ok<AccessNeeds, RulesProblem>(needs);
  });
  const rules: AccessRules = { current: async () => needs, change };

  return { rules, change, stored: () => needs };
}
