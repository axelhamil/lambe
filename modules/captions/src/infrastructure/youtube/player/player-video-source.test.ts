import { describe, expect, test } from "bun:test";
import { answerVideoQuestions } from "./player-video-relay";
import { PlayerVideoSource } from "./player-video-source";

const CHANNEL = "UCAuUUnT6oDeKwE6v1NGQxug";

const manual = (languageCode: string) => ({ languageCode, name: { simpleText: languageCode } });

const generated = (languageCode: string) => ({ languageCode, kind: "asr" });

const read = (captionTracks: object[], audioTracks: object[] = [{}]) => {
  const doc = new DOMParser().parseFromString(
    '<div id="movie_player" class="html5-video-player"></div>',
    "text/html",
  );
  const response = {
    videoDetails: { videoId: "iG9CE55wbtY", channelId: CHANNEL, author: "TED", viewCount: "1" },
    captions: { playerCaptionsTracklistRenderer: { captionTracks, audioTracks } },
  };

  Object.assign(doc.querySelector("#movie_player") ?? {}, { getPlayerResponse: () => response });
  answerVideoQuestions(doc);

  return new PlayerVideoSource(doc).current().toUndefined();
};

const languages = (...tracks: Parameters<typeof read>): string[] | undefined =>
  read(...tracks)?.originalLanguages.map((language) => language.value);

describe("PlayerVideoSource", () => {
  test("reads_the_video_and_its_channel_by_their_ids", () => {
    const video = read([generated("en")]);

    expect(video?.id.value).toBe("iG9CE55wbtY");
    expect(video?.channel.map(({ id, name }) => [id.value, name]).toUndefined()).toEqual([
      CHANNEL,
      "TED",
    ]);
  });

  test("the_original_language_is_the_spoken_one_not_the_first_track", () => {
    const dubbed = [{ audioTrackId: "fr.3" }, { audioTrackId: "en-US.4" }];

    expect(languages([manual("af"), manual("fr"), generated("en")])).toEqual(["en"]);
    expect(languages([manual("de"), manual("fr")], dubbed)).toEqual(["en-US"]);
  });

  test("an_unknown_original_keeps_every_candidate_and_no_track_gives_none", () => {
    expect(languages([manual("en"), manual("es")])).toEqual(["en", "es"]);
    expect(languages([])).toEqual([]);
  });

  test("a_page_that_does_not_answer_gives_no_video", () => {
    const doc = new DOMParser().parseFromString("<p>Home</p>", "text/html");

    expect(new PlayerVideoSource(doc).current().isNone()).toBe(true);

    answerVideoQuestions(doc);

    expect(new PlayerVideoSource(doc).current().isNone()).toBe(true);
  });
});
