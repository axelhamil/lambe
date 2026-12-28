import { describe, expect, test } from "bun:test";
import { spokenLineAt, type TranscriptStatus, transcriptProgress } from "./transcript";

const line = (startMs: number, status: TranscriptStatus = "translated") => ({
  startMs,
  endMs: startMs + 1000,
  text: `line ${startMs}`,
  status,
});

describe("transcript", () => {
  test("progress_leaves_out_the_lines_that_need_no_translation", () => {
    const lines = [line(0), line(1, "pending"), line(2, "missed"), line(3, "kept")];

    expect(transcriptProgress(lines)).toEqual({ translated: 1, missed: 1, pending: 1, total: 3 });
  });

  test("a_pause_belongs_to_the_line_just_spoken", () => {
    const lines = [line(1000), line(5000)];

    expect([0, 1000, 4000, 5000, 90000].map((ms) => spokenLineAt(lines, ms))).toEqual([
      -1, 0, 0, 1, 1,
    ]);
  });
});
