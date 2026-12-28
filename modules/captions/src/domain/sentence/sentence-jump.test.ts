import { describe, expect, test } from "bun:test";
import { type CaptionSentence, sentenceId } from "./caption-sentence";
import { jumpTarget } from "./sentence-jump";
import { VideoId } from "./value-objects/video-id.vo";

const videoId = VideoId.create("dQw4w9WgXcQ").getValue();

const sentence = (
  index: number,
  startMs: number,
  endMs: number,
  sound = false,
): CaptionSentence => ({
  id: sentenceId(videoId, index),
  index,
  startMs,
  endMs,
  text: `sentence ${index}`,
  sound,
  slot: { startMs, endMs },
});

const sentences = [
  sentence(0, 1000, 3000),
  sentence(1, 3000, 5000),
  sentence(2, 6000, 7000, true),
  sentence(3, 10000, 12000),
  sentence(4, 10000, 11000),
  sentence(5, 12000, 14000),
];

const targets = (playheadMs: number) => ({
  previous: jumpTarget(sentences, playheadMs, "previous").toUndefined(),
  replay: jumpTarget(sentences, playheadMs, "replay").toUndefined(),
  next: jumpTarget(sentences, playheadMs, "next").toUndefined(),
});

describe("jumpTarget", () => {
  test("previous_leaves_the_sentence_even_when_it_has_just_started", () => {
    expect(targets(3000)).toEqual({ previous: 1000, replay: 3000, next: 10000 });
    expect(targets(4900)).toEqual({ previous: 1000, replay: 3000, next: 10000 });
  });

  test("a_pause_or_a_sound_belongs_to_the_last_spoken_sentence", () => {
    expect(targets(6500)).toEqual({ previous: 1000, replay: 3000, next: 10000 });
  });

  test("sentences_spoken_together_count_as_one_stop", () => {
    expect(targets(10500)).toEqual({ previous: 3000, replay: 10000, next: 12000 });
    expect(targets(12000).previous).toBe(10000);
  });

  test("the_ends_of_the_video_never_send_the_wrong_way", () => {
    expect(targets(0)).toEqual({ previous: undefined, replay: undefined, next: 1000 });
    expect(targets(2000)).toEqual({ previous: 1000, replay: 1000, next: 3000 });
    expect(targets(60000)).toEqual({ previous: 10000, replay: 12000, next: undefined });
  });
});
