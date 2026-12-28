import { describe, expect, test } from "bun:test";
import type { AccessNeeds } from "../../domain/access-needs";
import { bubbleEverywhereState, youtubeState } from "../../domain/access-state";
import { OPTIONAL_HOSTS } from "../../domain/hosts";
import { fakePermissionChanges } from "../testing/fake-permission-changes";
import { AcceptDisclosureUseCase } from "./accept-disclosure.use-case";

const setup = (needs: Partial<AccessNeeds> = {}, grants = true) => {
  const fake = fakePermissionChanges(needs, grants);
  const accept = new AcceptDisclosureUseCase({ ...fake, now: () => 42 });

  return { ...fake, accept: () => accept.execute(fake.stored()) };
};

describe("AcceptDisclosureUseCase", () => {
  test("consent_requests_site_access_before_any_storage_write", async () => {
    const fake = setup();
    const grant = Promise.withResolvers<boolean>();
    fake.access.request.mockImplementationOnce(() => grant.promise);

    const consenting = fake.accept();

    expect(fake.access.request).toHaveBeenCalledWith(OPTIONAL_HOSTS);
    expect(fake.change).not.toHaveBeenCalled();

    grant.resolve(true);
    await consenting;

    expect(fake.stored().consentAt).toBe(42);
  });

  test("refused_access_still_records_consent_and_reports_missing_permission", async () => {
    const fake = setup({}, false);

    const saved = await fake.accept();
    const granted = await fake.access.granted();

    expect(saved.isSuccess).toBe(true);
    expect(fake.stored().consentAt).toBe(42);
    expect(bubbleEverywhereState(fake.stored(), granted)).toEqual({
      on: true,
      permissionMissing: true,
    });
    expect(youtubeState(fake.stored(), granted)).toEqual({ on: true, permissionMissing: true });
  });

  test("a_failing_permission_prompt_still_records_consent", async () => {
    const fake = setup();
    fake.access.request.mockImplementationOnce(() => Promise.reject(new Error("no gesture")));

    await fake.accept();

    expect(fake.stored().consentAt).toBe(42);
  });
});
