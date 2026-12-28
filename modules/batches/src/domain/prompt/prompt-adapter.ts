import type { Option } from "@lambe/kernel/option";
import type { ChatMessage } from "@lambe/translation/domain/contract/chat-message";
import type { ContentBrief } from "@lambe/translation/domain/contract/content-brief";
import type { Shortening } from "@lambe/translation/domain/contract/segment";
import type { Surroundings } from "@lambe/translation/domain/contract/surroundings";
import { languageName } from "@lambe/translation/domain/language/language-name";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { GlossaryEntry } from "../glossary/glossary";
import { type BatchSegment, encodeBatch } from "../piece/batch-format";
import { estimateTokens } from "../piece/budget";

export type ModelFamily = "translategemma" | "instruction";

export type BatchForm = "numbered" | "bare";

export interface PromptContext {
  source: Option<LanguageCode>;
  target: LanguageCode;
  brief: ContentBrief;
  guidelines: string;
  glossary: GlossaryEntry[];
  surroundings?: Surroundings | undefined;
}

export interface PromptInput extends PromptContext {
  segments: BatchSegment[];
  form: BatchForm;
}

export interface PromptAdapter {
  build(input: PromptInput): ChatMessage[];
  overheadTokens(input: PromptContext): number;
}

const TAGS = "every <xN/> and <gN>...</gN> tag exactly as given";

const PROTECTED_RULE =
  "Never translate or change anything inside <xN/>. Keep non breaking spaces and HTML entities such as &amp; and &lt; as they are.";

function counted(count: number, noun: string): string {
  return count === 1 ? `1 ${noun}` : `${count} ${noun}s`;
}

const LENGTH_LIMIT_TOKENS = 12;

export function shorteningTokens({ draft }: Shortening): number {
  return LENGTH_LIMIT_TOKENS + estimateTokens(draft);
}

function shorteningRules(segments: BatchSegment[]): string[] {
  const long = segments.flatMap(({ n, shortening }) =>
    shortening === undefined ? [] : [{ n, ...shortening }],
  );

  if (long.length === 0) return [];

  const drafts = long.map(({ n, draft }) => ({ n, markup: draft }));
  const limits = long.map(({ n, maxLength }) => `line ${n}: ${counted(maxLength, "character")}`);

  return [
    `This translation is correct but too long to be read in time:\n${encodeBatch(drafts)}`,
    "Translate again with fewer and shorter words. Drop filler words and repetitions, never an idea, a name, a number or a negation.",
    `Maximum length: ${limits.join(", ")}.`,
  ];
}

function captionRules({ segments, form }: PromptInput): string[] {
  if (form === "bare") return [];

  return [
    ...shorteningRules(segments),
    `The text has ${counted(segments.length, "numbered line")}. Return exactly ${counted(segments.length, "line")}, each starting with the same number in square brackets, even when a sentence runs over several lines.`,
  ];
}

const NEEDS_PROTECTION = /[<&\u00a0]/u;

function pageRules({ segments, form }: PromptInput): string[] {
  if (form === "bare" && !segments.some(({ markup }) => NEEDS_PROTECTION.test(markup))) return [];

  if (form === "bare")
    return [`Keep ${TAGS} and translate the text around and between them. ${PROTECTED_RULE}`];

  return [
    `The text is a list of ${counted(segments.length, "segment")}, one per line. Keep the number in square brackets at the start of every line and ${TAGS}, translate the text around and between them, and return exactly ${counted(segments.length, "line")}, each with its number. ${PROTECTED_RULE}`,
  ];
}

function glossaryRules({ glossary }: PromptInput): string[] {
  if (glossary.length === 0) return [];

  const terms = glossary.map(({ term, translation }) =>
    translation === ""
      ? `"${term}" stays "${term}", not translated`
      : `"${term}" is translated as "${translation}"`,
  );

  return [
    `Mandatory glossary, it wins over every other rule and over your own habits: ${terms.join("; ")}. Only adapt the plural, the capitals and the words around them.`,
  ];
}

export function formatRules(input: PromptInput): string[] {
  const rules = input.brief.kind === "captions" ? captionRules(input) : pageRules(input);

  return [...rules, ...glossaryRules(input)];
}

export function batchText({ segments, form }: PromptInput): string {
  if (form === "bare") return segments.map(({ markup }) => markup).join("\n");

  return encodeBatch(segments);
}

export function modelFamilyOf(model: string): ModelFamily {
  return model.startsWith("translategemma") ? "translategemma" : "instruction";
}

export function languageLabel(language: LanguageCode): { name: string; label: string } {
  const name = languageName(language.value, ["en"]);

  return { name, label: `${name} (${language.value})` };
}

export function overheadTokensOf(
  build: (input: PromptInput) => ChatMessage[],
  context: PromptContext,
): number {
  const messages = build({ ...context, segments: [], form: "numbered" });

  return estimateTokens(messages.map((message) => message.content).join(""));
}
