import { describe, expect, test } from "bun:test";
import { readFixture } from "@lambe/translation/infrastructure/testing/fixture-page";
import type { CaptionTrack } from "../../../domain/sentence/caption-track";
import { segmentSentences } from "../../../domain/sentence/segmentation";
import { parseTimedtext, type TimedtextErrorCode } from "./json3-track";

const timedtextUrl = (params: Record<string, string>): string =>
  `https://www.youtube.com/api/timedtext?${new URLSearchParams(params).toString()}`;

const MANUAL_EN = timedtextUrl({ v: "iG9CE55wbtY", lang: "en", fmt: "json3" });

const ASR_EN = timedtextUrl({ v: "iG9CE55wbtY", lang: "en", kind: "asr", fmt: "json3" });

const ASR_FR = timedtextUrl({ v: "8g5Aif1khO8", lang: "fr", kind: "asr", fmt: "json3" });

const parsedTrack = (url: string, body: string): CaptionTrack =>
  parseTimedtext({ url, body }).getValue();

const errorCodeOf = (url: string, body: string): TimedtextErrorCode =>
  parseTimedtext({ url, body }).getError().code;

describe("parseTimedtext", () => {
  test("manual_fixture_gives_one_unit_per_cue", async () => {
    const track = parsedTrack(MANUAL_EN, readFixture("youtube/manual-en.json3.json"));

    expect(track.videoId.value).toBe("iG9CE55wbtY");
    expect(track.language.value).toBe("en");
    expect(track.generated).toBe(false);
    expect(track.units).toHaveLength(23);
    expect(track.units[0]).toEqual({
      text: "Good morning. How are you?",
      startMs: 27103,
      endMs: 29678,
    });
    expect(track.units[6]?.text).toBe(
      "There have been three themes running through the conference,",
    );
  });

  test("asr_fixture_segments_into_sentences_of_at_most_twenty_words", async () => {
    const track = parsedTrack(ASR_EN, readFixture("youtube/asr-en.json3.json"));
    const sentences = segmentSentences(track);
    const wordCounts = sentences.map(
      (sentence) => sentence.text.split(/\s+/).filter(Boolean).length,
    );

    expect(sentences.length).toBeGreaterThan(1);
    expect(Math.max(...wordCounts)).toBeLessThanOrEqual(20);
  });

  test("asr_fixture_gives_timed_words_in_order", async () => {
    const track = parsedTrack(ASR_EN, readFixture("youtube/asr-en.json3.json"));
    const words = track.units.map((unit) => unit.text);

    expect(track.generated).toBe(true);
    expect(words.slice(0, 5)).toEqual(["[Music]", "good", "morning", "how", "are"]);
    expect(track.units[1]).toEqual({ text: "good", startMs: 26560, endMs: 26720 });
    expect(track.units[2]).toEqual({ text: "morning", startMs: 26720, endMs: 28400 });

    track.units.forEach((unit, index) => {
      const next = track.units[index + 1];

      expect(unit.endMs).toBeGreaterThanOrEqual(unit.startMs);

      if (next) expect(unit.endMs).toBe(next.startMs);
    });

    const last = track.units.at(-1);

    expect(last).toEqual({ text: "this", startMs: 68240, endMs: 69760 });
  });

  test("punctuated_automatic_fixture_segments_on_its_punctuation", async () => {
    const track = parsedTrack(ASR_EN, readFixture("youtube/asr-punctuated-en.json3.json"));
    const texts = segmentSentences(track).map((sentence) => sentence.text);

    expect(track.generated).toBe(true);
    expect(texts.slice(0, 4)).toEqual([
      "[Music]",
      "Welcome back to the workshop.",
      "Today we are going to sharpen an old kitchen knife.",
      "You only need a wet stone, a towel, and about ten quiet minutes.",
    ]);
  });

  test("newline_appends_are_not_words", async () => {
    const english = parsedTrack(ASR_EN, readFixture("youtube/asr-en.json3.json"));
    const french = parsedTrack(ASR_FR, readFixture("youtube/asr-fr.json3.json"));
    const units = [...english.units, ...french.units];

    expect(english.units).toHaveLength(110);
    expect(french.units).toHaveLength(175);
    expect(french.language.value).toBe("fr");
    expect(units.every((unit) => unit.text.trim() === unit.text && unit.text.length > 0)).toBe(
      true,
    );
  });

  test("automatic_words_without_an_offset_do_not_share_one_time", () => {
    const body = JSON.stringify({
      events: [
        {
          tStartMs: 1000,
          dDurationMs: 5000,
          segs: [{ utf8: "rivers" }, { utf8: " carve" }, { utf8: " deep" }, { utf8: " valleys" }],
        },
        { tStartMs: 3000, dDurationMs: 1000, segs: [{ utf8: "slowly" }] },
      ],
    });

    expect(parsedTrack(ASR_EN, body).units.map((unit) => unit.startMs)).toEqual([
      1000, 1500, 2000, 2500, 3000,
    ]);
  });

  test("a_repeated_event_is_read_once", () => {
    const event = { tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "Rivers." }] };
    const body = JSON.stringify({ events: [event, event] });

    expect(parsedTrack(ASR_EN, body).units).toHaveLength(1);
    expect(parsedTrack(MANUAL_EN, body).units).toHaveLength(1);
  });

  test("tlang_sets_the_track_language", async () => {
    const body = readFixture("youtube/asr-en.json3.json");
    const translated = timedtextUrl({
      v: "iG9CE55wbtY",
      lang: "en",
      kind: "asr",
      tlang: "fr",
      fmt: "json3",
    });

    const track = parsedTrack(translated, body);

    expect(track.language.value).toBe("fr");
    expect(track.generated).toBe(false);
  });

  const silent = JSON.stringify({
    events: [
      { tStartMs: 0, dDurationMs: 1000, wpWinPosId: 1 },
      { tStartMs: 10, aAppend: 1, segs: [{ utf8: "\n" }] },
    ],
  });
  const heard = readFixture("youtube/manual-en.json3.json");
  const VIDEO = "iG9CE55wbtY";

  test.each<[TimedtextErrorCode, string, string]>([
    ["TIMEDTEXT_NOT_JSON3", timedtextUrl({ v: VIDEO, lang: "en", fmt: "srv3" }), heard],
    ["TIMEDTEXT_NOT_JSON3", timedtextUrl({ v: VIDEO, lang: "en" }), heard],
    ["TIMEDTEXT_NO_VIDEO", timedtextUrl({ lang: "en", fmt: "json3" }), heard],
    ["TIMEDTEXT_NO_VIDEO", timedtextUrl({ v: "short", lang: "en", fmt: "json3" }), heard],
    ["TIMEDTEXT_NO_LANGUAGE", timedtextUrl({ v: VIDEO, fmt: "json3" }), heard],
    ["TIMEDTEXT_NO_LANGUAGE", timedtextUrl({ v: VIDEO, lang: "?", fmt: "json3" }), heard],
    ["TIMEDTEXT_MALFORMED", MANUAL_EN, "<transcript/>"],
    ["TIMEDTEXT_MALFORMED", MANUAL_EN, JSON.stringify({ events: "none" })],
    ["TIMEDTEXT_MALFORMED", MANUAL_EN, JSON.stringify({ events: [{ segs: [] }] })],
    ["TIMEDTEXT_EMPTY", ASR_EN, silent],
    ["TIMEDTEXT_EMPTY", MANUAL_EN, silent],
  ])("unusable_track_is_rejected %#: %s", (code, url, body) => {
    expect(errorCodeOf(url, body)).toBe(code);
  });
});
