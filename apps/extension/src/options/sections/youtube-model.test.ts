import { describe, expect, test } from "bun:test";
import { YOUTUBE_EMBED_HOSTS, YOUTUBE_HOSTS, YOUTUBE_MATCHES } from "@lambe/access/domain/hosts";
import { fakePermissionDeps } from "./testing/fake-permission-deps";
import { lacksEmbeds, youtubeModel } from "./youtube-model";

describe("youtube model", () => {
  test("enabling_requests_the_youtube_origin_then_saves", async () => {
    const fake = fakePermissionDeps();
    const grant = Promise.withResolvers<boolean>();
    fake.access.request.mockImplementationOnce(() => grant.promise);

    const changing = youtubeModel(fake.deps).setEnabled(true);

    expect(fake.access.request).toHaveBeenCalledWith(YOUTUBE_HOSTS);
    expect(fake.storage.writes).toEqual([]);

    grant.resolve(true);

    expect((await changing).isSuccess).toBe(true);
    expect((await fake.current()).youtube).toBe(true);
  });

  test("denied_grant_leaves_it_off", async () => {
    const fake = fakePermissionDeps({ youtube: false }, false);

    const changed = await youtubeModel(fake.deps).setEnabled(true);

    expect(changed.getError()).toEqual({ code: "PERMISSION_DENIED" });
    expect((await fake.current()).youtube).toBe(false);
    expect(fake.storage.writes).toEqual([]);
  });

  test("someone_who_only_opened_youtube_is_offered_the_embedded_videos_without_losing_captions", async () => {
    const fake = fakePermissionDeps({ youtube: true });
    const settings = await fake.current();

    expect(lacksEmbeds(settings, YOUTUBE_MATCHES)).toBe(true);
    expect(lacksEmbeds(settings, YOUTUBE_HOSTS)).toBe(false);
    expect(lacksEmbeds({ ...settings, youtube: false }, YOUTUBE_MATCHES)).toBe(false);

    await youtubeModel(fake.deps).allowEmbeds();

    expect(fake.access.request).toHaveBeenCalledWith(YOUTUBE_EMBED_HOSTS);
  });
});
