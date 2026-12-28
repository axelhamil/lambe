import type { ChatMessage } from "@lambe/translation/domain/contract/chat-message";
import type { ContentBrief, PageBrief } from "@lambe/translation/domain/contract/content-brief";
import { captionContextLines } from "./caption-context";
import { guidelinesTextOf, TONE_RULE } from "./guidelines";
import type { PromptAdapter, PromptInput } from "./prompt-adapter";
import { batchText, formatRules, languageLabel, overheadTokensOf } from "./prompt-adapter";
import { surroundingsLines } from "./surroundings-line";

function briefLines(brief: PageBrief): string[] {
  return [
    `Site: ${brief.host}`,
    `Title: ${brief.title}`,
    brief.description === "" ? "" : `Description: ${brief.description}`,
    brief.headings.length === 0 ? "" : `Headings: ${brief.headings.join(" | ")}`,
  ].filter((line) => line !== "");
}

function ruleLines(input: PromptInput): string[] {
  const { brief, target, guidelines } = input;

  if (brief.kind === "captions") return [...captionContextLines(brief, target), TONE_RULE];

  return [
    "Page context:",
    ...briefLines(brief),
    "Infer the field of the page from this context.",
    ...surroundingsLines(input),
    guidelinesTextOf(guidelines),
  ];
}

const SUBJECTS = {
  page: { content: "a web page", language: "the page's language" },
  captions: { content: "a video's captions", language: "the video's language" },
} satisfies Record<ContentBrief["kind"], { content: string; language: string }>;

function build(input: PromptInput): ChatMessage[] {
  const { source, target, brief } = input;
  const to = languageLabel(target);
  const subject = SUBJECTS[brief.kind];
  const from = source.map((language) => languageLabel(language).label).unwrapOr(subject.language);

  const system = [
    `You translate segments of ${subject.content} from ${from} into ${to.label}.`,
    ...ruleLines(input),
    ...formatRules(input),
    "Return only the translation, and nothing else.",
  ].join("\n");

  return [
    { role: "system", content: system },
    { role: "user", content: `Translate these segments:\n\n${batchText(input)}` },
  ];
}

export const instructionPrompt: PromptAdapter = {
  build,
  overheadTokens: (input) => overheadTokensOf(build, input),
};
