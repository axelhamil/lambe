import { describe, expect, test } from "bun:test";
import { YOUTUBE_HOSTS } from "../../domain/hosts";
import { fakePermissionChanges } from "../testing/fake-permission-changes";
import { SwitchYoutubeCaptionsUseCase } from "./switch-youtube-captions.use-case";

describe("SwitchYoutubeCaptionsUseCase", () => {
  test("enabling_requests_the_youtube_origin_then_saves", async () => {
    const fake = fakePermissionChanges({ youtube: false });
    const grant = Promise.withResolvers<boolean>();
    fake.access.request.mockImplementationOnce(() => grant.promise);

    const changing = new SwitchYoutubeCaptionsUseCase(fake.permissions).execute(true);

    expect(fake.access.request).toHaveBeenCalledWith(YOUTUBE_HOSTS);
    expect(fake.change).not.toHaveBeenCalled();

    grant.resolve(true);

    expect((await changing).isSuccess).toBe(true);
    expect(fake.stored().youtube).toBe(true);
  });

  test("denied_grant_leaves_it_off", async () => {
    const fake = fakePermissionChanges({ youtube: false }, false);

    const changed = await new SwitchYoutubeCaptionsUseCase(fake.permissions).execute(true);

    expect(changed.getError()).toEqual({ code: "PERMISSION_DENIED" });
    expect(fake.stored().youtube).toBe(false);
    expect(fake.change).not.toHaveBeenCalled();
  });
});
