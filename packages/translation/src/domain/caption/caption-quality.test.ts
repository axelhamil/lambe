import { describe, expect, test } from "bun:test";
import { measureCaptions } from "./caption-quality";

const line = (startMs: number, endMs: number, text: string) => ({ startMs, endMs, text });

describe("measureCaptions", () => {
  test("counts_each_sentence_split_over_lines_once", () => {
    const { sentences } = measureCaptions([
      line(0, 1000, "There are three themes"),
      line(1000, 2000, "running through the talk,"),
      line(2000, 3000, "and they matter. Here is"),
      line(3000, 4000, "the first one."),
      line(4000, 5000, "(Laughter)"),
      line(5000, 6000, "It stands alone."),
      line(6000, 7000, "A last one that"),
      line(7000, 8000, "never ends"),
      line(8000, 9000, "[Music]"),
    ]);

    expect(sentences.unwrap()).toEqual({ total: 4, cut: 3 });
  });

  test("cut_sentences_are_unknown_without_any_punctuation", () => {
    const { sentences } = measureCaptions([
      line(0, 1000, "how are you it's been"),
      line(1000, 2000, "great hasn't it"),
    ]);

    expect(sentences.isNone()).toBe(true);
  });

  test("reading_speed_counts_characters_per_second_above_17", () => {
    const { readingSpeed } = measureCaptions([
      line(0, 1000, "a".repeat(17)),
      line(2000, 3000, "a".repeat(18)),
      line(4000, 6000, "a".repeat(10)),
      line(7000, 8000, "a".repeat(30)),
    ]);

    expect(readingSpeed).toEqual({ median: 17.5, aboveLimit: 2 });
  });

  test("wraps_each_caption_on_42_characters_between_words", () => {
    const word = "abcdefghij";
    const { wrapping } = measureCaptions([
      line(0, 1000, "a".repeat(42)),
      line(2000, 3000, Array(4).fill(word).join(" ")),
      line(4000, 5000, Array(7).fill(word).join("\n")),
    ]);

    expect(wrapping).toEqual({ total: 6, max: 3, overTwoLines: 1 });
  });

  test("flags_durations_outside_five_sixths_of_a_second_to_7_seconds", () => {
    const { durations } = measureCaptions([
      line(0, 832, "Short."),
      line(1000, 1834, "Fine."),
      line(2000, 9000, "Fine."),
      line(10000, 17001, "Long."),
    ]);

    expect(durations).toEqual({ tooShort: 1, tooLong: 1 });
  });

  test("counts_gaps_under_half_a_second_in_time_order", () => {
    const { shortGaps } = measureCaptions([
      line(3000, 4000, "Third."),
      line(0, 1000, "First."),
      line(1100, 2501, "Second."),
      line(4000, 5000, "Touching."),
      line(5500, 6000, "Half a second later."),
      line(5900, 6500, "Overlapping."),
    ]);

    expect(shortGaps).toBe(2);
  });
});
