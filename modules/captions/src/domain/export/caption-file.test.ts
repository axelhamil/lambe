import { describe, expect, test } from "bun:test";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { CaptionLine } from "../playback/caption-timeline";
import { VideoId } from "../sentence/value-objects/video-id.vo";
import { captionFile } from "./caption-file";

const line = (startMs: number, endMs: number, text: string): CaptionLine => ({
  startMs,
  endMs,
  original: text,
  text,
  translated: true,
  pending: false,
});

const fileOf = (format: "srt" | "vtt", lines: CaptionLine[], title = "Rivers") =>
  captionFile({
    format,
    lines,
    title,
    videoId: VideoId.create("dQw4w9WgXcQ").getValue(),
    language: LanguageCode.create("fr").getValue(),
  });

const LINES = [line(3_725_042, 3_727_000, "Tom & Léa :\n« Où ça ? »"), line(0, 1500.4, "Bonjour.")];

describe("caption file", () => {
  test("srt_numbers_the_captions_in_order_with_their_breaks", () => {
    expect(fileOf("srt", LINES).content).toBe(
      "1\n00:00:00,000 --> 00:00:01,500\nBonjour.\n\n2\n01:02:05,042 --> 01:02:07,000\nTom & Léa :\n« Où ça ? »\n",
    );
  });

  test("vtt_has_its_header_and_escapes_what_it_would_read_as_markup", () => {
    expect(fileOf("vtt", [...LINES, line(4_000_000, 4_001_000, "a --> <b>")]).content).toBe(
      "WEBVTT\n\n00:00:00.000 --> 00:00:01.500\nBonjour.\n\n01:02:05.042 --> 01:02:07.000\nTom &amp; Léa :\n« Où ça ? »\n\n01:06:40.000 --> 01:06:41.000\na --&gt; &lt;b&gt;\n",
    );
  });

  test("a_caption_with_nothing_to_show_or_no_time_is_left_out", () => {
    const lines = [
      line(0, 1000, " \n "),
      line(1000, 1000, "Flash"),
      line(2000, 3000, "Un\n\ndeux"),
    ];

    expect(fileOf("srt", lines).content).toBe("1\n00:00:02,000 --> 00:00:03,000\nUn\ndeux\n");
  });

  test("words_that_look_like_srt_markup_stay_words", () => {
    const { content } = fileOf("srt", [line(0, 1000, "La balise <b>, 2 < 3 et {\\an8}")]);

    expect(content).toContain("La balise <\u2060b>, 2 < 3 et {\u2060\\an8}");
  });

  test.each([
    ["Rivers: why? / part 1", "Rivers why part 1 [dQw4w9WgXcQ].fr.srt"],
    ["..\\..\\etc\u202e\u0000", "etc [dQw4w9WgXcQ].fr.srt"],
    ["", "[dQw4w9WgXcQ].fr.srt"],
    ["Été 🌊 川", "Été 🌊 川 [dQw4w9WgXcQ].fr.srt"],
  ])("the_title_%p_gives_a_safe_file_name", (title, name) => {
    expect(fileOf("srt", LINES, title).name).toBe(name);
  });

  test("a_very_long_title_still_fits_a_file_system", () => {
    const { name } = fileOf("vtt", LINES, "🌊".repeat(300));

    expect(new TextEncoder().encode(name).length).toBeLessThan(255);
    expect(name).toEndWith("🌊 [dQw4w9WgXcQ].fr.vtt");
  });
});
