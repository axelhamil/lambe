import { describe, expect, test } from "bun:test";
import { Option } from "@lambe/kernel/option";
import type { CaptionBrief, PageBrief } from "@lambe/translation/domain/contract/content-brief";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { PromptInput } from "./prompt-adapter";
import { translateGemmaPrompt } from "./translategemma-prompt";

const language = (code: string): LanguageCode => LanguageCode.create(code).getValue();

const brief: PageBrief = {
  kind: "page",
  host: "github.com",
  url: "https://github.com/about-forks",
  title: "Contributing guide",
  description: "How to open a pull request.",
  headings: ["Contributing", "Forking the repository"],
  sourceLanguage: Option.some(language("en")),
};

const input = (overrides: Partial<PromptInput> = {}): PromptInput => ({
  source: Option.some(language("en")),
  target: language("fr"),
  brief,
  segments: [
    { n: 1, markup: "Open a <g1>pull request</g1>." },
    { n: 2, markup: "Run <x1/> first." },
  ],
  form: "numbered",
  guidelines: "",
  glossary: [],
  ...overrides,
});

const captionBrief: CaptionBrief = {
  kind: "captions",
  videoId: "dQw4w9WgXcQ",
  host: "www.youtube.com",
  topics: ["forks", "Git Weekly"],
  generated: true,
  preceding: ["p".repeat(120), "q".repeat(120)],
  known: [],
};

const CUSTOM = "Use formal French and translate every technical term.";

const contentOf = (prompt: PromptInput): string =>
  translateGemmaPrompt.build(prompt)[0]?.content ?? "";

describe("translateGemmaPrompt", () => {
  test("produces_one_user_message_and_no_system", () => {
    const messages = translateGemmaPrompt.build(input());

    expect(messages).toHaveLength(1);
    expect(messages[0]?.role).toBe("user");
  });

  test("uses_model_card_wording", () => {
    const content = contentOf(input());

    expect(content).toStartWith(
      "You are a professional English (en) to French (fr) translator. Your goal is to accurately convey the meaning and nuances of the original English text while adhering to French grammar, vocabulary, and cultural sensitivities.",
    );
    expect(content).toContain(
      "Produce only the French translation, without any additional explanations or commentary. Please translate the following English text into French:",
    );
  });

  test("states_tag_preservation_rule", () => {
    const content = contentOf(input());

    expect(content).toContain(
      "at the start of every line and every <xN/> and <gN>...</gN> tag exactly as given",
    );
  });

  test("states_the_line_count_and_never_writes_a_number_placeholder", () => {
    for (const prompt of [input(), input({ brief: captionBrief })]) {
      expect(contentOf(prompt)).toMatch(/return exactly 2 lines/i);
      expect(contentOf(prompt)).not.toContain("[N]");
    }
  });

  test("bare_form_never_speaks_of_tags_to_a_text_without_any", () => {
    const [message] = translateGemmaPrompt.build(
      input({ form: "bare", segments: [{ n: 1, markup: "Constructor" }] }),
    );

    expect(message?.content).not.toContain("<xN/>");
  });

  test("bare_form_sends_the_text_alone_without_any_numbering", () => {
    const content = contentOf(
      input({ form: "bare", segments: [{ n: 1, markup: "Run <x1/> first." }] }),
    );

    expect(content).toEndWith("into French:\n\n\nRun <x1/> first.");
    expect(content).not.toContain("number");
  });

  test("unknown_source_uses_generic_wording", () => {
    const content = contentOf(input({ source: Option.none() }));

    expect(content).toStartWith("You are a professional translator into French (fr).");
    expect(content).toContain("Please translate the following text into French:");
    expect(content).not.toContain("English");
  });

  test("includes_encoded_batch_after_the_instructions", () => {
    const content = contentOf(input());

    expect(content).toEndWith(
      "into French:\n\n\n[1] Open a <g1>pull request</g1>.\n[2] Run <x1/> first.",
    );
  });

  test("caption_brief_keeps_one_user_message_and_the_model_card_opening", () => {
    const captions = input({ brief: captionBrief });
    const messages = translateGemmaPrompt.build(captions);

    expect(messages).toHaveLength(1);
    expect(messages[0]?.role).toBe("user");
    expect(contentOf(captions)).toStartWith(
      "You are a professional English (en) to French (fr) translator.",
    );
    expect(contentOf(captions)).toEndWith(
      "into French:\n\n\n[1] Open a <g1>pull request</g1>.\n[2] Run <x1/> first.",
    );
    expect(
      translateGemmaPrompt.overheadTokens({
        source: captions.source,
        target: captions.target,
        brief: captionBrief,
        guidelines: "",
        glossary: [],
      }),
    ).toBeLessThan(520);
  });

  test("caption_brief_replaces_the_page_context_line", () => {
    const content = contentOf(input({ brief: captionBrief }));

    expect(content).toContain("Subjects of the video: forks, Git Weekly.");
    expect(content).toContain("Each line is one sentence of the video's spoken captions");
    expect(content).toContain("The captions come from speech recognition");
    expect(content).toContain("Previous lines, for context only, do not translate them:");
    expect(content).not.toContain("Context: the text comes from");
    expect(content).not.toContain("Leave terms of art");
    expect(content).not.toContain("<xN/>");
    expect(content).toContain("Return exactly 2 lines");
  });

  test("custom_guidelines_replace_the_default_block", () => {
    const content = contentOf(input({ guidelines: CUSTOM }));

    expect(content).toContain(CUSTOM);
    expect(content).not.toContain("Leave terms of art");
    expect(content).toContain(
      "at the start of every line and every <xN/> and <gN>...</gN> tag exactly as given",
    );
  });

  test("caption_prompt_ignores_guidelines", () => {
    expect(contentOf(input({ brief: captionBrief, guidelines: CUSTOM }))).toBe(
      contentOf(input({ brief: captionBrief })),
    );
  });
});
