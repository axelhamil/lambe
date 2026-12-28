import { describe, expect, test } from "bun:test";
import { fakePermissionChanges } from "../testing/fake-permission-changes";
import { AllowSiteUseCase } from "./allow-site.use-case";

describe("AllowSiteUseCase", () => {
  test("an_address_typed_without_its_scheme_is_translated_on_its_own_once_granted", async () => {
    const fake = fakePermissionChanges();

    const allowed = await new AllowSiteUseCase(fake.permissions).execute(" example.org/news ");

    expect(allowed.getValue().origin).toBe("https://example.org");
    expect(fake.access.request).toHaveBeenCalledWith(["https://example.org/*"]);
    expect(fake.stored().sites).toEqual([
      { origin: "https://example.org", autoTranslate: true, hideBubble: false },
    ]);
  });

  test("an_address_that_is_not_a_site_asks_for_nothing", async () => {
    const fake = fakePermissionChanges();

    const allowed = await new AllowSiteUseCase(fake.permissions).execute("not a site");

    expect(allowed.getError()).toEqual({ code: "SITE_ADDRESS_INVALID" });
    expect(fake.access.request).not.toHaveBeenCalled();
  });
});
