import type { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "../domain/language/value-objects/language-code.vo";
import type { PageBrief } from "../domain/page/page-brief";
import type { LanguageDetector } from "./ports/language-detector";

export async function sourceLanguageOf(
  { title, headings, sourceLanguage }: PageBrief,
  detector: LanguageDetector,
): Promise<Option<LanguageCode>> {
  const sample = [title, headings[0] ?? ""].join(" ").trim();

  if (sourceLanguage.isSome() || sample === "") return sourceLanguage;

  return detector.detect(sample);
}
