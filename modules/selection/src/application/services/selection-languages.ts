import { Option } from "@lambe/kernel/option";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import { sourceLanguageOf } from "@lambe/translation/application/source-language";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import { isTooShortToDetect } from "@lambe/translation/domain/language/skip-policy";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { sourceLanguageAmong } from "../../domain/language/source-language";

export class SelectionLanguages {
  public constructor(private readonly detector: LanguageDetector) {}

  public async detect(text: string, length = text.length): Promise<Option<LanguageCode>> {
    if (isTooShortToDetect(length)) return Option.none();

    return this.detector.detect(text).catch(() => Option.none());
  }

  public async sourceOf(text: string, brief: PageBrief): Promise<Option<LanguageCode>> {
    const page = await sourceLanguageOf(brief, this.detector).catch(() =>
      Option.none<LanguageCode>(),
    );

    return sourceLanguageAmong(await this.detect(text), page);
  }
}
