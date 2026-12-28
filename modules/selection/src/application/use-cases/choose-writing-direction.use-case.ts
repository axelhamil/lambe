import { Option } from "@lambe/kernel/option";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import { isTooShortToDetect } from "@lambe/translation/domain/language/skip-policy";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { typedLinesOf } from "../../domain/text/typed-lines";

export interface WritingPlace {
  brief: PageBrief;
  seen(): string;
  around?(): string;
  reading: LanguageCode;
}

export interface WritingDirection {
  from: LanguageCode;
  to: LanguageCode;
}

const LONGEST_SAMPLE = 3000;

function wordsOf(text: string): string {
  return typedLinesOf(text)
    .map((line) => line.words)
    .join("\n");
}

export async function writingDirectionOf(
  text: string,
  { brief, seen, around, reading }: WritingPlace,
  detector: LanguageDetector,
): Promise<WritingDirection> {
  const detect = async (sample: string): Promise<Option<LanguageCode>> => {
    if (isTooShortToDetect(sample.trim().length)) return Option.none();

    return detector.detect(sample).catch(() => Option.none());
  };
  const written = await detect(wordsOf(text));
  const from = written.isSome()
    ? written.unwrap()
    : (await detect(wordsOf((around?.() ?? "").slice(0, LONGEST_SAMPLE)))).unwrapOr(reading);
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
