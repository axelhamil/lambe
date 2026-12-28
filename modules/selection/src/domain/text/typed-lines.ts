import { Option } from "@lambe/kernel/option";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { parseMarkup, plainTextOf, toMarkup } from "@lambe/translation/domain/text/markup";

export interface TypedLine {
  before: string;
  text: string;
  words: string;
  markup: string;
  kept: string[];
}

export const LINE_BREAKS = /(^\s+|(?<!\s)\s*\n\s*|(?<!\s)\s+$)/;

const LINE_START = /^(?:(?:>|[-*+]|\d+[.)]|#{1,6}|\[[ xX]\])\s+)+/;

const FENCE = /^(?:```|~~~)/;

const KEPT = new RegExp(
  [
    "`+[^`]+`+",
    String.raw`(?:https?:\/\/|www\.)(?:[^\s<>()[\]]|\([^\s<>()]*\))+(?<![.,;:!?'"])`,
    String.raw`(?<=\]\()[^\s()]+`,
    String.raw`(?<![\w.+-])[\w.+-]{1,64}@[\w-]+(?:\.[\w-]+)+`,
    String.raw`(?<!\w)@[\w-]+(?:[./][\w-]+)*`,
    String.raw`(?<![\w:]):[a-z][\w+-]*:(?!\w)`,
  ].join("|"),
  "g",
);

function readLine(before: string, written: string): TypedLine {
  const start = LINE_START.exec(written)?.[0] ?? "";
  const text = written.slice(start.length);
  const kept = text.match(KEPT) ?? [];
  const parts = text.split(KEPT);
  const nodes = parts.flatMap((part, key): InlineNode[] =>
    key < kept.length
      ? [
          { kind: "text", text: part },
          { kind: "atom", key },
        ]
      : [{ kind: "text", text: part }],
  );

  return { before: before + start, text, words: parts.join(" "), markup: toMarkup(nodes), kept };
}

function untouched(before: string, text: string): TypedLine {
  return { before, text, words: "", markup: "", kept: [] };
}

export function typedLinesOf(text: string): TypedLine[] {
  const parts = text.split(LINE_BREAKS);
  const lines: TypedLine[] = [];
  let inCode = false;

  for (let index = 0; index < parts.length; index += 2) {
    const before = parts[index - 1] ?? "";
    const line = parts[index] ?? "";
    const isFence = FENCE.test(line);

    lines.push(inCode || isFence ? untouched(before, line) : readLine(before, line));

    if (isFence) inCode = !inCode;
  }

  return lines;
}

export function restoreKept(markup: string, kept: string[]): Option<string> {
  if (kept.length === 0) return plainTextOf(markup);

  const nodes = parseMarkup(markup).unwrapOr([]);
  const keys = nodes.flatMap((node) => (node.kind === "atom" ? [node.key] : []));
  const isWhole = keys.length === kept.length && new Set(keys).size === kept.length;

  if (!isWhole || nodes.some(({ kind }) => kind === "group")) return Option.none();

  return Option.some(
    nodes
      .map((node) => {
        if (node.kind === "text") return node.text;

        return node.kind === "atom" ? (kept[node.key] ?? "") : "";
      })
      .join(""),
  );
}
