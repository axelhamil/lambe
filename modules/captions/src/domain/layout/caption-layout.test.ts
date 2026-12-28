import { describe, expect, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { type CaptionSentence, sentenceId } from "../sentence/caption-sentence";
import { VideoId } from "../sentence/value-objects/video-id.vo";
import { captionLines, spreadOriginal, spreadTranslation, textOfLines } from "./caption-layout";

const language = (code: string): LanguageCode => LanguageCode.create(code).getValue();

const lasting = (endMs: number, text = "source"): CaptionSentence => ({
  id: sentenceId(VideoId.create("dQw4w9WgXcQ").getValue(), 0),
  index: 0,
  startMs: 0,
  endMs,
  text,
  sound: false,
  slot: { startMs: 0, endMs },
});

const texts = (translation: string, target = "fr", endMs = 10_000): string[] =>
  spreadTranslation(lasting(endMs), translation, language(target)).map(({ text }) => text);

const spans = (translation: string, endMs: number): number[][] =>
  spreadTranslation(lasting(endMs), translation, language("fr")).map((line) => [
    line.startMs,
    line.endMs,
  ]);

const LONG =
  "Trois thèmes ont été abordés pendant cette conférence, et ils sont pertinents pour ce que je veux dire.";

describe("spreadTranslation", () => {
  test("a_long_sentence_is_cut_at_its_punctuation_then_at_its_phrases", () => {
    expect(texts(LONG)).toEqual([
      "Trois thèmes ont été abordés\npendant cette conférence,",
      "et ils sont pertinents\npour ce que je veux dire.",
    ]);
  });

  test("a_cut_never_parts_an_article_from_its_noun", () => {
    expect(texts("Nous avons longuement regardé la magnifique cathédrale", "fr", 4000)).toEqual([
      "Nous avons longuement regardé\nla magnifique cathédrale",
    ]);
    expect(texts("Ayer estuvimos hablando con la extraordinaria directora", "es", 4000)).toEqual([
      "Ayer estuvimos hablando\ncon la extraordinaria directora",
    ]);
  });

  test("captions_share_the_time_in_proportion_to_their_text", () => {
    expect(spans(LONG, 10_000)).toEqual([
      [0, 5340],
      [5340, 10_000],
    ]);
  });

  test("a_caption_lasts_from_five_sixths_of_a_second_to_seven_seconds", () => {
    expect(spans("Merci.", 20_000)).toEqual([[0, 7000]]);
    expect(spans("Merci.", 7200)).toEqual([[0, 6700]]);

    const [first] = spans(
      "Oui, je suis vraiment très heureux de vous retrouver ici ce soir avec toute votre famille.",
      1800,
    );

    expect((first?.[1] ?? 0) - (first?.[0] ?? 0)).toBeGreaterThanOrEqual(834);
  });

  test("scripts_without_spaces_get_shorter_lines_cut_between_words", () => {
    expect(texts("会議で発表された、三つのテーマがあります。", "ja", 5000)).toEqual([
      "会議で発表された、\n三つのテーマがあります。",
    ]);
  });

  test("the_lines_of_a_sentence_join_back_into_its_text", () => {
    const joined = (translation: string, target: string): string =>
      textOfLines(spreadTranslation(lasting(10_000), translation, language(target)));
    const japanese =
      "川は何千年もかけて谷を削り、その形をゆっくりと変えていきました。そして今も続いています。";

    expect(joined(japanese, "ja")).toBe(japanese);
    expect(joined(LONG, "fr")).toBe(LONG);
  });

  test("a_word_longer_than_a_line_is_cut_to_fit", () => {
    expect(
      texts("x".repeat(100))
        .join("\n")
        .split("\n")
        .map((line) => line.length),
    ).toEqual([42, 42, 16]);
  });
});

describe("captionLines", () => {
  test("only_a_sentence_still_waiting_for_its_translation_is_pending", () => {
    const originals = ["Hello.", "[Music]"].map((text) =>
      spreadOriginal(lasting(5000, text), language("en")),
    );

    expect(
      captionLines(originals, new Map([[1, Option.none()]])).map((line) => [
        line.text,
        line.pending,
      ]),
    ).toEqual([
      ["Hello.", true],
      ["[Music]", false],
    ]);
  });

  test("a_pending_sentence_shows_its_source_text_within_the_same_limits", () => {
    const source = "One is the extraordinary evidence of human creativity in all of the talks";
    const originals = [
      spreadOriginal(lasting(5000, source), language("en")),
      spreadOriginal(lasting(5000, "Bye."), language("en")),
    ];
    const translated = spreadTranslation(lasting(5000), "Salut !", language("fr"));

    expect(
      captionLines(originals, new Map([[1, Option.some(translated)]])).map((line) => [
        line.text,
        line.translated,
      ]),
    ).toEqual([
      ["One is the extraordinary evidence\nof human creativity in all of the talks", false],
      ["Salut\u00a0!", true],
    ]);
  });
});
