import { describe, expect, test } from "bun:test";
import { textSlots } from "@lambe/translation/domain/text/block-translation";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { toMarkup } from "@lambe/translation/domain/text/markup";
import { estimateTokens } from "./budget";
import { splitNodes } from "./split";

const markupOf = (pieces: InlineNode[][]): string => pieces.map(toMarkup).join(" ");

const textPieces = (text: string, maxTokens: number): string[] =>
  splitNodes([{ kind: "text", text }], maxTokens)
    .getValue()
    .map((piece) => textSlots(piece).join(""));

describe("splitNodes", () => {
  test("never_cuts_inside_a_group_or_atom", () => {
    const group: InlineNode = {
      kind: "group",
      key: 1,
      children: [{ kind: "text", text: "Inner one is here. Inner two is here. Inner three." }],
    };
    const nodes: InlineNode[] = [
      { kind: "text", text: "First sentence is here. Second sentence is here. " },
      group,
      { kind: "text", text: " Then " },
      { kind: "atom", key: 1 },
      { kind: "text", text: " runs. Last sentence is here." },
    ];

    const pieces = splitNodes(nodes, 25).getValue();

    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.filter((piece) => piece.includes(group))).toHaveLength(1);
    expect(pieces.filter((piece) => piece.some((node) => node.kind === "atom"))).toHaveLength(1);
    expect(markupOf(pieces)).toBe(toMarkup(nodes));
  });
});

describe("splitNodes on a single text", () => {
  test("prefers_sentence_boundaries", () => {
    const text = "One two three four. Five six seven eight. Nine ten.";

    const pieces = textPieces(text, 10);

    expect(pieces).toEqual(["One two three four. ", "Five six seven eight. ", "Nine ten."]);
  });

  test("falls_back_to_whitespace_inside_a_long_sentence", () => {
    const text = "alpha beta gamma delta epsilon zeta eta theta";

    const pieces = textPieces(text, 5);

    expect(pieces.join("")).toBe(text);
    expect(pieces.every((piece) => estimateTokens(piece) <= 5)).toBe(true);
    expect(pieces.flatMap((piece) => piece.trim().split(" "))).toEqual(text.split(" "));
    expect(pieces[0]).toBe("alpha beta ");
  });
});
