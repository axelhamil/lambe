import { describe, expect, test } from "bun:test";
import { decodeBatch, decodeStreamedBatch, encodeBatch, lineBeingWritten } from "./batch-format";

const TWO = ["Hello", "Bye"];

const THREE = ["Hello", "Bye", "Again"];

describe("batch format", () => {
  test("encode_writes_one_numbered_line_per_segment", () => {
    expect(
      encodeBatch([
        { n: 1, markup: "Hello" },
        { n: 2, markup: "World" },
      ]),
    ).toBe("[1] Hello\n[2] World");
  });

  test("markup_round_trips_through_the_numbered_line_format", () => {
    const segments = [
      { n: 1, markup: "Lancez <x1/> puis <g1>ouvrez <g2>ceci</g2></g1> &amp; voilà" },
      { n: 2, markup: "[2] is a footnote, not a number" },
      { n: 3, markup: "<g4>Fork</g4>" },
    ];

    expect(
      decodeBatch(
        encodeBatch(segments),
        segments.map(({ markup }) => markup),
      ),
    ).toEqual(new Map(segments.map(({ n, markup }) => [n, markup])));
  });

  test("decode_extracts_segments_from_noisy_output", () => {
    const response = [
      "Here is the translation:",
      "```french",
      "[1] Bonjour",
      "`[2]  le monde ",
      "```",
      "",
      "I kept every tag.",
    ].join("\n");

    expect(decodeBatch(response, TWO)).toEqual(
      new Map([
        [1, "Bonjour"],
        [2, "le monde"],
      ]),
    );
  });

  test("decode_drops_a_segment_that_spills_onto_an_unnumbered_line", () => {
    const response = ["[1] Bonjour", "le monde", "[2] Au revoir", "[3] Encore"].join("\n");

    expect(decodeBatch(response, THREE)).toEqual(
      new Map([
        [2, "Au revoir"],
        [3, "Encore"],
      ]),
    );
  });

  test.each([
    ["too_many", "[1] a\n[2] b\n[3] c"],
    ["too_few", "[1] a"],
    ["skipped", "[2] b"],
    ["repeated", "[1] a\n[1] b\n[2] c"],
    ["unnumbered_with_another_count", "a\nb\nc"],
    ["placeholder_on_some_lines_only", "[N] a\nb"],
  ])("decode_rejects_the_whole_reply_when_lines_are_%s", (_, response) => {
    expect(decodeBatch(response, TWO)).toEqual(new Map());
  });

  test("decode_removes_a_number_written_twice", () => {
    expect(decodeBatch("[1] [1] Bonjour\n[2] [2] Au revoir", TWO)).toEqual(
      new Map([
        [1, "Bonjour"],
        [2, "Au revoir"],
      ]),
    );
  });

  test("decode_keeps_ordinals_that_the_source_has", () => {
    expect(decodeBatch("1. Installer\n2. Lancer", ["1. Install", "2. Run"])).toEqual(
      new Map([
        [1, "1. Installer"],
        [2, "2. Lancer"],
      ]),
    );
  });

  test("decode_of_one_segment_refuses_an_unnumbered_comment", () => {
    expect(decodeBatch("Bonjour", ["Hello"])).toEqual(new Map([[1, "Bonjour"]]));
    expect(decodeBatch("Bonjour\nI kept the tone.", ["Hello"])).toEqual(new Map());
  });

  test("streamed_decode_holds_back_the_line_still_being_written", () => {
    expect(decodeStreamedBatch("[1] Bonjour.\n[2] Lan", TWO)).toEqual(new Map([[1, "Bonjour."]]));
    expect(decodeStreamedBatch("[1] Bonjour.\n", TWO)).toEqual(new Map());
  });

  test("streamed_decode_stops_as_soon_as_the_numbers_go_wrong", () => {
    expect(decodeStreamedBatch("[1] a\n[2] b\n[3] c", TWO)).toEqual(new Map());
    expect(decodeStreamedBatch("[1] a\n[1] b\n[2] c", TWO)).toEqual(new Map());
  });

  test("line_being_written_is_whole_from_its_line_break_to_the_next_number", () => {
    const line = (partial: string) => lineBeingWritten(partial, TWO).toUndefined();

    expect(line("[1] Bon")).toEqual({ n: 1, text: "Bon", isWhole: false });
    expect(line("[1] Bonjour.\n")).toEqual({ n: 1, text: "Bonjour.", isWhole: true });
    expect(line("[1] Bonjour.\n[2")).toEqual({ n: 1, text: "Bonjour.", isWhole: true });
    expect(line("[1] Bonjour.\n[2] Au")).toEqual({ n: 2, text: "Au", isWhole: false });
  });

  test("line_being_written_is_nothing_once_the_reply_spills_or_loses_count", () => {
    expect(lineBeingWritten("[1] Bonjour\ntout", TWO).isNone()).toBe(true);
    expect(lineBeingWritten("[1] a\n[3] b", TWO).isNone()).toBe(true);
    expect(lineBeingWritten("[1] a\n[2] b\n[3] c", TWO).isNone()).toBe(true);
  });
});
