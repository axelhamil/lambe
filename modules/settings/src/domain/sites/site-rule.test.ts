import { describe, expect, test } from "bun:test";
import { siteRuleOf, withSiteRule } from "./site-rule";

const ORIGIN = "https://example.com";

describe("site rules", () => {
  test("rule_with_both_flags_off_is_removed", () => {
    const sites = withSiteRule([], { origin: ORIGIN, autoTranslate: true, hideBubble: false });

    expect(siteRuleOf(sites, ORIGIN).autoTranslate).toBe(true);
    expect(
      withSiteRule(sites, { origin: ORIGIN, autoTranslate: false, hideBubble: false }),
    ).toEqual([]);
  });
});
