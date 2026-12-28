import { toMarkup } from "@lambe/translation/domain/text/markup";
import { LINE_BREAKS, type TypedLine } from "./typed-lines";

export interface Paragraph extends TypedLine {
  id: string;
}

export function selectedLinesOf(text: string): TypedLine[] {
  const parts = text.split(LINE_BREAKS);

  return parts.flatMap((part, index) =>
    index % 2 === 0
      ? [
          {
            text: part,
            before: parts[index - 1] ?? "",
            words: part,
            markup: toMarkup([{ kind: "text", text: part }]),
            kept: [],
          },
        ]
      : [],
  );
}

export function numbered(lines: TypedLine[]): Paragraph[] {
  let next = 0;

  return lines.map((line) => ({ ...line, id: line.words === "" ? "" : `${next++}` }));
}
