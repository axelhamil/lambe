export interface TextMatch {
  start: number;
  end: number;
}

export interface SearchableText {
  folded: string;
  starts: number[];
  ends: number[];
}

const ACCENTS = /[\u0300-\u036f]/g;

const EQUIVALENTS: Record<string, string> = {
  œ: "oe",
  æ: "ae",
  ß: "ss",
  đ: "d",
  ø: "o",
  ł: "l",
  "’": "'",
  "\u00a0": " ",
  "\u202f": " ",
};

function fold(character: string): string {
  const plain = character.normalize("NFD").replace(ACCENTS, "").normalize("NFC").toLowerCase();

  return EQUIVALENTS[plain] ?? plain;
}

export function searchable(text: string): SearchableText {
  const starts: number[] = [];
  const ends: number[] = [];
  let folded = "";
  let index = 0;

  for (const character of text) {
    const start = index;

    index += character.length;

    const plain = fold(character);

    if (plain === "" && ends.length > 0) ends[ends.length - 1] = index;

    for (let unit = 0; unit < plain.length; unit += 1) {
      starts.push(start);
      ends.push(index);
    }

    folded += plain;
  }

  return { folded, starts, ends };
}

export function matchesIn({ folded, starts, ends }: SearchableText, query: string): TextMatch[] {
  const wanted = searchable(query.trim()).folded;
  const matches: TextMatch[] = [];

  if (wanted === "") return matches;

  let from = folded.indexOf(wanted);

  while (from !== -1) {
    const last = from + wanted.length - 1;

    matches.push({ start: starts[from] ?? 0, end: ends[last] ?? 0 });
    from = folded.indexOf(wanted, last + 1);
  }

  return matches;
}
