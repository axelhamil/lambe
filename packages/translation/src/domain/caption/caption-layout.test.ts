import { describe, expect, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import { captionLines, spreadTranslation } from "./caption-layout";
import { type CaptionSentence, type CuePart, sentenceId } from "./caption-sentence";
import { VideoId } from "./value-objects/video-id.vo";

const videoId = VideoId.create("dQw4w9WgXcQ").getValue();

const part = (cue: number, startMs: number, endMs: number, text: string): CuePart => ({
  cue,
  startMs,
  endMs,
  text,
});

const sentenceOf = (index: number, ...cues: CuePart[]): CaptionSentence => ({
  id: sentenceId(videoId, index),
  index,
  startMs: cues[0]?.startMs ?? 0,
  endMs: cues.at(-1)?.endMs ?? 0,
  text: cues.map(({ text }) => text).join(" "),
  sound: false,
  cues,
});

const shown = (sentence: CaptionSentence, translation: string): [number, number, string][] =>
  spreadTranslation(sentence, translation).map(({ startMs, endMs, text }) => [
    startMs,
    endMs,
    text,
  ]);

const ten = "abcd fghij";

const even = sentenceOf(0, part(0, 0, 1000, ten), part(1, 1100, 3000, ten));

const uneven = sentenceOf(0, part(0, 0, 1000, ten), part(1, 1100, 3000, `${ten} ${ten} ${ten}`));

describe("spreadTranslation", () => {
  test("cuts_between_words_in_proportion_to_the_source_text", () => {
    expect(shown(even, "aaaa bbbb cccc dddd")).toEqual([
      [0, 1000, "aaaa bbbb"],
      [1100, 3000, "cccc dddd"],
    ]);
    expect(shown(uneven, "aaaa bbbb cccc dddd")).toEqual([
      [0, 1000, "aaaa"],
      [1100, 3000, "bbbb cccc dddd"],
    ]);
  });

  test("prefers_a_cut_after_a_nearby_punctuation_mark", () => {
    expect(shown(even, "un deux, trois quatre cinq").map(([, , text]) => text)).toEqual([
      "un deux,",
      "trois quatre cinq",
    ]);
    expect(shown(even, "un, deux trois quatre cinq six").map(([, , text]) => text)).toEqual([
      "un, deux trois",
      "quatre cinq six",
    ]);
  });

  test("never_leaves_a_spaced_mark_alone_on_a_side", () => {
    expect(shown(even, "ouiii ? non").map(([, , text]) => text)).toEqual(["ouiii ?", "non"]);
    expect(shown(even, "dit « bonjour").map(([, , text]) => text)).toEqual(["dit", "« bonjour"]);
  });

  test("a_translation_with_fewer_words_than_cues_keeps_its_last_line_to_the_end", () => {
    const three = sentenceOf(0, ...even.cues, part(2, 3000, 4000, ten));

    expect(shown(three, "Bonjour")).toEqual([[0, 4000, "Bonjour"]]);
    expect(shown(three, "Bonjour vous")).toEqual([
      [0, 1000, "Bonjour"],
      [1100, 4000, "vous"],
    ]);
  });

  test("cuts_a_language_written_without_spaces_between_words", () => {
    const lines = shown(even, "会議で発表された、三つのテーマがあります。").map(
      ([, , text]) => text,
    );

    expect(lines).toEqual(["会議で発表された、", "三つのテーマがあります。"]);
  });
});

describe("captionLines", () => {
  test("a_cue_shared_by_two_pending_sentences_shows_whole_until_one_is_translated", () => {
    const first = sentenceOf(0, part(0, 0, 1000, "It was"), part(1, 1000, 1500, "late."));
    const second = sentenceOf(1, part(1, 1500, 3000, "We went"), part(2, 3000, 4000, "home."));
    const lines = (settled: Map<number, Option<ReturnType<typeof spreadTranslation>>>) =>
      captionLines([first, second], settled).map(({ startMs, endMs, text, translated }) => [
        startMs,
        endMs,
        text,
        translated,
      ]);

    expect(lines(new Map([[0, Option.none()]]))).toEqual([
      [0, 1000, "It was", false],
      [1000, 3000, "late. We went", false],
      [3000, 4000, "home.", false],
    ]);
    expect(lines(new Map([[0, Option.some(spreadTranslation(first, "Il était tard."))]]))).toEqual([
      [0, 1000, "Il était", true],
      [1000, 1500, "tard.", true],
      [1500, 3000, "We went", false],
      [3000, 4000, "home.", false],
    ]);
  });
});
