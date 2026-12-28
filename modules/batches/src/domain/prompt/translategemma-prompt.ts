import type { ChatMessage } from "@lambe/translation/domain/contract/chat-message";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import { captionContextLines } from "./caption-context";
import { guidelinesTextOf } from "./guidelines";
import type { PromptAdapter, PromptInput } from "./prompt-adapter";
import { batchText, formatRules, languageLabel, overheadTokensOf } from "./prompt-adapter";
import { surroundingsLines } from "./surroundings-line";

function contextLine(brief: PageBrief, guidelines: string): string {
  const headings = brief.headings.length > 0 ? ` Headings: ${brief.headings.join(" | ")}.` : "";

  return `Context: the text comes from ${brief.host}, page "${brief.title}".${headings} ${guidelinesTextOf(guidelines)}`;
}

function contentLines(input: PromptInput): string[] {
  const { brief, target, guidelines } = input;

  if (brief.kind === "captions") return captionContextLines(brief, target);

  return [contextLine(brief, guidelines), ...surroundingsLines(input)];
}

function build(input: PromptInput): ChatMessage[] {
  const { source, target } = input;
  const to = languageLabel(target);
  const from = source.map(languageLabel);

  const opening = from
    .map(
      ({ name, label }) =>
        `You are a professional ${label} to ${to.label} translator. Your goal is to accurately convey the meaning and nuances of the original ${name} text while adhering to ${to.name} grammar, vocabulary, and cultural sensitivities.`,
    )
    .unwrapOr(
      `You are a professional translator into ${to.label}. Your goal is to accurately convey the meaning and nuances of the original text while adhering to ${to.name} grammar, vocabulary, and cultural sensitivities.`,
    );

  const sourceText = from.map(({ name }) => `${name} text`).unwrapOr("text");

  const request = `Produce only the ${to.name} translation, without any additional explanations or commentary. Please translate the following ${sourceText} into ${to.name}:`;

  const content = [
    opening,
    ...contentLines(input),
    ...formatRules(input),
    `${request}\n\n\n${batchText(input)}`,
  ].join("\n");

  return [{ role: "user", content }];
}

export const translateGemmaPrompt: PromptAdapter = {
  build,
  overheadTokens: (input) => overheadTokensOf(build, input),
};
