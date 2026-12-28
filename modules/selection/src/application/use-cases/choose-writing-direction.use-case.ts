import { Option } from "@lambe/kernel/option";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import { typedLinesOf } from "../../domain/text/typed-lines";
import type { SelectionLanguages } from "../services/selection-languages";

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

export class ChooseWritingDirectionUseCase {
  public constructor(private readonly languages: SelectionLanguages) {}

  public async execute(text: string, place: WritingPlace): Promise<WritingDirection> {
    const { around, reading } = place;
    const written = await this.detect(wordsOf(text));
    const from = written.isSome()
      ? written.unwrap()
      : (await this.detect(wordsOf((around?.() ?? "").slice(0, LONGEST_SAMPLE)))).unwrapOr(reading);
    const other = await this.otherPageLanguage(from, place);

    return { from, to: other.unwrapOr(reading) };
  }

  private async otherPageLanguage(
    from: LanguageCode,
    { brief, seen }: WritingPlace,
  ): Promise<Option<LanguageCode>> {
    const pageLanguages = [
      async () => brief.sourceLanguage,
      () => this.detect([brief.title, ...brief.headings].join(" ")),
      () => this.detect(seen()),
    ];

    for (const read of pageLanguages) {
      const other = (await read()).filter((language) => !language.sharesPrimarySubtagWith(from));

      if (other.isSome()) return other;
    }

    return Option.none();
  }

  private detect(sample: string): Promise<Option<LanguageCode>> {
    return this.languages.detect(sample, sample.trim().length);
  }
}
