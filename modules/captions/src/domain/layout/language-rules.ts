import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";

export interface LanguageRules {
  breakWords: string[];
  abbreviations: string[];
  boundWords: string[];
  phraseWords: string[];
}

function words(list: string): string[] {
  return list.split(" ");
}

const RULES: Record<string, LanguageRules> = {
  en: {
    breakWords: ["and", "but", "so", "because", "then", "i mean", "you know"],
    abbreviations: ["mr.", "mrs.", "ms.", "dr.", "st.", "vs.", "e.g.", "i.e.", "etc.", "u.s."],
    boundWords: words(
      "a an the my your his her its our their this that these those of to in on at for with by from into and or but so because if when than as i you he she it we they not very no is are was were be been have has had will would can could should mr mrs dr ve ll re m s",
    ),
    phraseWords: words(
      "and or but so because if when while where who which that than as to of in on at for with by from into about before after until",
    ),
  },
  fr: {
    breakWords: ["et", "mais", "donc", "parce que", "alors", "puis", "en fait"],
    abbreviations: ["m.", "mme.", "p. ex.", "etc.", "cf."],
    boundWords: words(
      "le la les un une des du de au aux ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs quel quelle quels quelles chaque quelques plusieurs je tu il elle on nous vous ils elles ne se me te y à en dans par pour sur sous avec sans chez vers entre et ou mais donc car que qui dont où si quand comme très plus trop est sont a ont ai as avons avez était étaient m mme",
    ),
    phraseWords: words(
      "et ou mais donc car que qu' qui dont où si s' quand comme lorsque puisque parce puis alors afin pour avec sans dans sur sous par chez vers entre à au aux de d' du des en avant après pendant depuis",
    ),
  },
};

const BASE_RULES: LanguageRules = {
  breakWords: [],
  abbreviations: [],
  boundWords: [],
  phraseWords: [],
};

export function rulesFor(language: LanguageCode): LanguageRules {
  return RULES[language.primarySubtag()] ?? BASE_RULES;
}
