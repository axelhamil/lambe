import { describe, expect, test } from "bun:test";
import { fakePermissionChanges } from "../testing/fake-permission-changes";
import { ChangeSiteRuleUseCase } from "./change-site-rule.use-case";

const ORIGIN = "https://example.org";

describe("ChangeSiteRuleUseCase", () => {
  test("removing_the_last_flag_removes_the_rule_and_its_permission", async () => {
    const fake = fakePermissionChanges({
      bubbleEverywhere: false,
      sites: [{ origin: ORIGIN, autoTranslate: true, hideBubble: false }],
    });

    await new ChangeSiteRuleUseCase(fake.permissions).execute({
      origin: ORIGIN,
      autoTranslate: false,
      hideBubble: false,
    });

    expect(fake.stored().sites).toEqual([]);
    expect(fake.access.remove).toHaveBeenCalledWith([`${ORIGIN}/*`]);
  });
});
