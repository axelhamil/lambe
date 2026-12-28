import type { Option } from "@lambe/kernel/option";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";

export async function pageLanguageOf(
  { sourceLanguage, title, headings }: PageBrief,
  detector: LanguageDetector,
): Promise<Option<LanguageCode>> {
  if (sourceLanguage.isSome()) return sourceLanguage;

  return detector.detect([title, ...headings].join(" "));
}
