import { describe, expect, test } from "bun:test";
import { encodeBatch } from "@lambe/translation/domain/batch/batch-format";
import {
  fakeReply,
  ModelRecorder,
  promptSegments,
  requestLevels,
  segmentTotals,
} from "./model-server";

const prompt = (markups: string[]): string =>
  `Translate the following English text into French:\n\n\n${encodeBatch(
    markups.map((markup, index) => ({ n: index + 1, markup })),
  )}`;

describe("bench fake model", () => {
  test("marks every word and leaves tags and numbering intact", () => {
    const segments = promptSegments(prompt(["Read the <g1>manual </g1><x2/> first", "A &amp; B"]));

    expect(fakeReply(segments)).toBe(
      "[1] Read¤ the¤ <g1>manual¤ </g1><x2/> first¤\n[2] A¤ &amp; B¤",
    );
  });

  test("counts the segments under 12 characters without their tags", () => {
    const totals = segmentTotals(["<g1>Reply</g1>", "A &amp; B", "A much longer sentence"]);

    expect(totals).toEqual({ segments: 3, short: 2 });
  });

  test("a request has the level of its most important text", () => {
    const texts = { main: ["Read the manual & start"], menus: ["Pricing"] };

    const levels = requestLevels(
      [["<g1>Read the</g1> manual &amp; start", "Pricing"], ["Pricing"], ["Updated"]],
      texts,
    );

    expect(levels).toEqual({ main: 1, side: 1, menu: 1 });
  });

  test("fails the chosen request and only that one", () => {
    const recorder = new ModelRecorder(2);

    const failed = [1, 2, 3].map(() => recorder.receive(["Hello"]).mustFail);

    expect(failed).toEqual([false, true, false]);
    expect(recorder.totals()).toEqual({ requests: 3, segments: 3, short: 3 });
  });
});
