import { describe, expect, test } from "bun:test";
import { slotsOf } from "./caption-slots";

const slots = (...spans: [number, number][]): number[][] =>
  slotsOf(spans.map(([startMs, endMs]) => ({ startMs, endMs }))).map(({ startMs, endMs }) => [
    startMs,
    endMs,
  ]);

describe("slotsOf", () => {
  test("a_gap_under_half_a_second_is_closed", () => {
    expect(slots([0, 2000], [2499, 5000])[0]).toEqual([0, 2499]);
    expect(slots([0, 2000], [2500, 5000])[0]).toEqual([0, 2000]);
  });

  test("silence_keeps_a_caption_half_a_second_longer_without_opening_a_short_gap", () => {
    expect(slots([0, 2000], [5000, 7000])).toEqual([
      [0, 2500],
      [5000, 7500],
    ]);
    expect(slots([0, 2000], [2800, 5000])[0]).toEqual([0, 2300]);
  });

  test("a_flash_borrows_from_silence_or_from_a_longer_neighbour", () => {
    expect(slots([0, 100], [5000, 7000])[0]).toEqual([0, 834]);
    expect(slots([0, 400], [400, 3000])).toEqual([
      [0, 834],
      [834, 3500],
    ]);
    expect(slots([0, 700], [700, 1400], [1400, 2100])[1]).toEqual([700, 1400]);
  });

  test("only_voices_heard_together_overlap", () => {
    expect(slots([0, 4000], [2000, 6000])[0]).toEqual([0, 2000]);
    expect(slots([0, 4000], [100, 5000], [5000, 7000])).toEqual([
      [0, 4500],
      [100, 5000],
      [5000, 7500],
    ]);
    expect(slots([0, 9000], [2000, 4000], [9000, 11000])).toEqual([
      [0, 9000],
      [2000, 4500],
      [9000, 11500],
    ]);
  });
});
