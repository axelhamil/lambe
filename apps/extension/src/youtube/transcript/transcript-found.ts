import type { TranscriptLine } from "@lambe/translation/domain/caption/transcript";
import {
  matchesIn,
  type SearchableText,
  searchable,
  type TextMatch,
} from "@lambe/translation/domain/caption/transcript-search";

export interface FoundLine {
  index: number;
  line: TranscriptLine;
  matches: TextMatch[] | undefined;
}

export type LineSearch = (lines: TranscriptLine[], query: string) => FoundLine[];

export function createLineSearch(): LineSearch {
  const known = new Map<string, SearchableText>();

  const foldedOf = (text: string): SearchableText => {
    const folded = known.get(text) ?? searchable(text);

    known.set(text, folded);

    return folded;
  };

  return (lines, query) => {
    if (query === "") return lines.map((line, index) => ({ index, line, matches: undefined }));

    return lines.flatMap((line, index) => {
      const matches = matchesIn(foldedOf(line.text), query);

      return matches.length === 0 ? [] : [{ index, line, matches }];
    });
  };
}
