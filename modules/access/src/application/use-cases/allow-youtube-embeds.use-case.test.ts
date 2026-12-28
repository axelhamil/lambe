import { describe, expect, test } from "bun:test";
import { lacksEmbeds } from "../../domain/access-state";
import { YOUTUBE_EMBED_HOSTS, YOUTUBE_HOSTS, YOUTUBE_MATCHES } from "../../domain/hosts";
import { fakePermissionChanges } from "../testing/fake-permission-changes";
import { AllowYoutubeEmbedsUseCase } from "./allow-youtube-embeds.use-case";

describe("AllowYoutubeEmbedsUseCase", () => {
  test("someone_who_only_opened_youtube_is_offered_the_embedded_videos_without_losing_captions", async () => {
    const fake = fakePermissionChanges({ youtube: true });
    const needs = fake.stored();

    expect(lacksEmbeds(needs, YOUTUBE_MATCHES)).toBe(true);
    expect(lacksEmbeds(needs, YOUTUBE_HOSTS)).toBe(false);
    expect(lacksEmbeds({ ...needs, youtube: false }, YOUTUBE_MATCHES)).toBe(false);

    await new AllowYoutubeEmbedsUseCase(fake.permissions).execute();

    expect(fake.access.request).toHaveBeenCalledWith(YOUTUBE_EMBED_HOSTS);
  });

  test("youtube_turned_off_while_the_browser_asks_stays_off", async () => {
    const fake = fakePermissionChanges({ youtube: true });
    fake.access.request.mockImplementation(async () => {
      await fake.rules.change({ kind: "youtube", on: false });
      return true;
    });

    await new AllowYoutubeEmbedsUseCase(fake.permissions).execute();

    expect(fake.stored().youtube).toBe(false);
  });
});
