import { Option } from "@lambe/kernel/option";
import { isTooShortToDetect } from "../domain/language/skip-policy";
import type { LanguageCode } from "../domain/language/value-objects/language-code.vo";
import type { PageBrief } from "../domain/page/page-brief";
import { typedLinesOf } from "../domain/plain-text/typed-lines";
import type { LanguageDetector } from "./ports/language-detector";

export interface WritingPlace {
  brief: PageBrief;
  seen(): string;
  reading: LanguageCode;
}

export interface WritingDirection {
  from: LanguageCode;
  to: LanguageCode;
}

export async function writingDirectionOf(
  text: string,
  { brief, seen, reading }: WritingPlace,
  detector: LanguageDetector,
): Promise<WritingDirection> {
  const detect = async (sample: string): Promise<Option<LanguageCode>> => {
    if (isTooShortToDetect(sample.trim().length)) return Option.none();

    return detector.detect(sample).catch(() => Option.none());
  };
  const words = typedLinesOf(text).map((line) => line.words);
  const from = (await detect(words.join("\n"))).unwrapOr(reading);
  const pageLanguages = [
    async () => brief.sourceLanguage,
    () => detect([brief.title, ...brief.headings].join(" ")),
    () => detect(seen()),
  ];

  for (const read of pageLanguages) {
    const other = (await read()).filter((language) => !language.sharesPrimarySubtagWith(from));

    if (other.isSome()) return { from, to: other.unwrap() };
  }

  return { from, to: reading };
}
