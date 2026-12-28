import { describe, expect, test } from "bun:test";
import type { CaptionBrief } from "@lambe/translation/domain/contract/content-brief";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { captionContextLines } from "./caption-context";

const french = LanguageCode.create("fr").getValue();

const brief: CaptionBrief = {
  kind: "captions",
  videoId: "dQw4w9WgXcQ",
  host: "www.youtube.com",
  topics: ["forks", "Git Weekly"],
  generated: false,
  preceding: [],
  known: [],
};

describe("captionContextLines", () => {
  test("states_one_sentence_per_line_in_the_target_language", () => {
    expect(captionContextLines(brief, french)).toEqual([
      "Subjects of the video: forks, Git Weekly.",
      "Each line is one sentence of the video's spoken captions, in playback order. Translate every line on its own line as natural spoken French, short enough to read as a subtitle. Do not merge, split or reorder lines.",
    ]);
  });

  test("adds_the_speech_recognition_rule_only_for_generated", () => {
    const rule =
      "The captions come from speech recognition: punctuation and capitals may be missing and some words may be misheard. Translate the most likely meaning.";

    expect(captionContextLines({ ...brief, generated: true }, french)).toContain(rule);
    expect(captionContextLines(brief, french)).not.toContain(rule);
  });

  test("lists_preceding_lines_as_context_only", () => {
    const lines = captionContextLines(
      { ...brief, topics: [], preceding: ["So you want a fork.", "Here is why."] },
      french,
    );

    expect(lines.at(-1)).toBe(
      "Previous lines, for context only, do not translate them: So you want a fork. / Here is why.",
    );
    expect(lines.some((line) => line.startsWith("Subjects"))).toBe(false);
  });

  test("lists_known_lines_with_their_translation", () => {
    const known = [{ source: "The bank is soft.", translation: "La berge est molle." }];

    expect(captionContextLines({ ...brief, known }, french).at(-1)).toBe(
      "Lines already translated, for context only. Keep the same words for the same names and terms:\nThe bank is soft. => La berge est molle.",
    );
  });
});
