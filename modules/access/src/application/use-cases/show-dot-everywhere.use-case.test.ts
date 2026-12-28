import { describe, expect, test } from "bun:test";
import { OPTIONAL_HOSTS } from "../../domain/hosts";
import { fakePermissionChanges } from "../testing/fake-permission-changes";
import { ShowDotEverywhereUseCase } from "./show-dot-everywhere.use-case";

const REMOTE_PROVIDER = { baseUrl: "https://api.example.com/v1" };

describe("ShowDotEverywhereUseCase", () => {
  test("bubble_everywhere_is_saved_only_after_the_grant", async () => {
    const fake = fakePermissionChanges({ bubbleEverywhere: false });
    const grant = Promise.withResolvers<boolean>();
    fake.access.request.mockImplementationOnce(() => grant.promise);

    const changing = new ShowDotEverywhereUseCase(fake.permissions).execute(true);

    expect(fake.access.request).toHaveBeenCalledWith(OPTIONAL_HOSTS);
    expect(fake.change).not.toHaveBeenCalled();

    grant.resolve(true);

    expect((await changing).isSuccess).toBe(true);
    expect(fake.stored().bubbleEverywhere).toBe(true);
  });

  test("denied_grant_leaves_the_setting_off", async () => {
    const fake = fakePermissionChanges({ bubbleEverywhere: false }, false);

    const changed = await new ShowDotEverywhereUseCase(fake.permissions).execute(true);

    expect(changed.getError()).toEqual({ code: "PERMISSION_DENIED" });
    expect(fake.change).not.toHaveBeenCalled();
    expect(fake.stored().bubbleEverywhere).toBe(false);
  });

  test("turning_it_off_keeps_origins_a_site_rule_still_needs", async () => {
    const fake = fakePermissionChanges({
      sites: [{ origin: "https://example.org", autoTranslate: true, hideBubble: false }],
    });

    const changed = await new ShowDotEverywhereUseCase(fake.permissions).execute(false);

    expect(fake.stored().bubbleEverywhere).toBe(false);
    expect(fake.access.remove).not.toHaveBeenCalled();
    expect(changed.getValue().kept).toContain("neededElsewhere");
  });

  test("turning_it_off_removes_https_access_and_says_http_access_stays", async () => {
    const fake = fakePermissionChanges({ youtube: false });

    const changed = await new ShowDotEverywhereUseCase(fake.permissions).execute(false);

    expect(fake.access.remove).toHaveBeenCalledWith(["https://*/*"]);
    expect(changed.getValue().kept).toEqual(["httpSites"]);
  });

  test("turning_it_off_keeps_the_access_a_remote_provider_needs", async () => {
    const fake = fakePermissionChanges({ provider: REMOTE_PROVIDER });

    const changed = await new ShowDotEverywhereUseCase(fake.permissions).execute(false);

    expect(fake.access.remove).not.toHaveBeenCalled();
    expect(changed.getValue().kept).toContain("neededElsewhere");
  });
});
