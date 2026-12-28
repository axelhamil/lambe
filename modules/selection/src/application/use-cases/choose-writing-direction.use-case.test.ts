import { describe, expect, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { SelectionLanguages } from "../services/selection-languages";
import { ChooseWritingDirectionUseCase } from "./choose-writing-direction.use-case";

const language = (code: string): LanguageCode => LanguageCode.create(code).getValue();

const FRENCH = "Merci beaucoup pour cette correction.";
const ENGLISH = "Thanks a lot for this correction.";

const detector = {
  detect: async (text: string) => {
    if (text.includes("Merci beaucoup")) return Option.some(language("fr"));

    return text.includes("Thanks a lot")
      ? Option.some(language("en"))
      : Option.none<LanguageCode>();
  },
};

const direction = async (
  text: string,
  page: { declared?: string; title?: string; seen?: string; around?: string },
) => {
  const { from, to } = await new ChooseWritingDirectionUseCase(
    new SelectionLanguages(detector),
  ).execute(text, {
    brief: {
      kind: "page",
      host: "a.dev",
      url: "https://a.dev",
      title: page.title ?? "",
      description: "",
      headings: [],
      sourceLanguage: Option.fromNullable(page.declared).map(language),
    },
    seen: () => page.seen ?? "",
    around: () => page.around ?? "",
    reading: language("fr"),
  });

  return `${from.value}>${to.value}`;
};

describe("which way typed text is translated", () => {
  test("into_the_language_of_the_page", async () => {
    expect(await direction(FRENCH, { declared: "en-US" })).toBe("fr>en-US");
  });

  test("into_the_reading_language_when_already_in_the_one_of_the_page", async () => {
    expect(await direction(ENGLISH, { declared: "en" })).toBe("en>fr");
  });

  test("a_site_shown_in_the_reading_language_around_foreign_text_follows_that_text", async () => {
    expect(await direction(FRENCH, { declared: "fr", title: ENGLISH })).toBe("fr>en");
    expect(await direction(FRENCH, { declared: "fr", seen: ENGLISH })).toBe("fr>en");
  });

  test("a_word_too_short_to_recognize_takes_the_language_of_the_text_it_was_selected_in", async () => {
    expect(await direction("bow", { declared: "en", around: ENGLISH })).toBe("en>fr");
    expect(await direction("arc", { declared: "en", around: FRENCH })).toBe("fr>en");
  });

  test("a_text_too_short_to_recognize_is_taken_as_the_reading_language", async () => {
    expect(await direction("Merci !", { declared: "en" })).toBe("fr>en");
  });
});
