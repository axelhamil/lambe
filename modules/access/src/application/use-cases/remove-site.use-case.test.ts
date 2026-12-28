import { describe, expect, test } from "bun:test";
import { fakePermissionChanges } from "../testing/fake-permission-changes";
import { RemoveSiteUseCase } from "./remove-site.use-case";

const PROVIDER_ORIGIN = "https://api.example.com";

describe("RemoveSiteUseCase", () => {
  test("removing_a_site_rule_on_the_provider_host_keeps_its_access", async () => {
    const fake = fakePermissionChanges({
      provider: { baseUrl: `${PROVIDER_ORIGIN}/v1` },
      sites: [{ origin: PROVIDER_ORIGIN, autoTranslate: true, hideBubble: false }],
    });

    const changed = await new RemoveSiteUseCase(fake.permissions).execute(PROVIDER_ORIGIN);

    expect(fake.stored().sites).toEqual([]);
    expect(fake.access.remove).not.toHaveBeenCalled();
    expect(changed.getValue().kept).toEqual(["neededElsewhere"]);
  });
});
