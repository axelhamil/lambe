import type { Option } from "@lambe/kernel/option";
import type { DomPageSurface } from "@lambe/pages/infrastructure/dom/surface/dom-page-surface";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";

export async function pageLanguageOf(
  surface: Pick<DomPageSurface, "readBrief">,
  detector: LanguageDetector,
): Promise<Option<LanguageCode>> {
  const { sourceLanguage, title, headings } = surface.readBrief();

  if (sourceLanguage.isSome()) return sourceLanguage;

  return detector.detect([title, ...headings].join(" "));
}
