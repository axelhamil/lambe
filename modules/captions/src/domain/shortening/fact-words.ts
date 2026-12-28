import { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";

export interface FactWords {
  negations: ReadonlySet<string>;
  restriction?: RegExp;
  numbers: ReadonlyMap<string, string>;
}

function negationsIn(list: string): Set<string> {
  return new Set(list.split(" "));
}

function numbersIn(list: string): Map<string, string> {
  return new Map(
    list.split(" ").map((entry) => {
      const [word = "", value = ""] = entry.split(":");

      return [word, value];
    }),
  );
}

const FACT_WORDS: Record<string, FactWords> = {
  en: {
    negations: negationsIn("not no never none nothing nobody nowhere neither nor without cannot t"),
    numbers: numbersIn(
      "two:2 three:3 four:4 five:5 six:6 seven:7 eight:8 nine:9 ten:10 eleven:11 twelve:12 thirteen:13 fourteen:14 fifteen:15 sixteen:16 seventeen:17 eighteen:18 nineteen:19 twenty:20 thirty:30 forty:40 fifty:50 sixty:60 seventy:70 eighty:80 ninety:90 hundred:100 thousand:1000 million:million billion:billion",
    ),
  },
  fr: {
    negations: negationsIn(
      "ne n pas jamais rien aucun aucune ni non sans ignore ignores ignorons ignorez ignorent",
    ),
    restriction:
      /(?<!\p{L})n(?:e\s+|['’])(?:(?!(?:pas|plus|jamais|rien|aucune?)\s)\S+\s+){1,3}qu(?:e\s|['’])/giu,
    numbers: numbersIn(
      "deux:2 trois:3 quatre:4 cinq:5 six:6 sept:7 huit:8 neuf:9 dix:10 onze:11 douze:12 treize:13 quatorze:14 quinze:15 seize:16 vingt:20 trente:30 quarante:40 cinquante:50 soixante:60 cent:100 cents:100 mille:1000 million:million millions:million milliard:milliard milliards:milliard",
    ),
  },
};

export function factWordsFor(language: LanguageCode): Option<FactWords> {
  return Option.fromNullable(FACT_WORDS[language.primarySubtag()]);
}
