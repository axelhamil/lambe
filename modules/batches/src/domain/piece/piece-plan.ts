import { Result } from "@lambe/kernel/result";
import type { SegmentFailureCode } from "@lambe/translation/domain/contract/segment";
import { type EdgeShell, peelEdges, rewrapEdges } from "@lambe/translation/domain/text/edge-shell";
import { withoutEmptyGroups } from "@lambe/translation/domain/text/empty-groups";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { parseMarkup, toMarkup } from "@lambe/translation/domain/text/markup";
import type { SegmentGroup } from "../segment/segment-group";
import type { Piece, PieceResult } from "./piece";
import { splitNodes } from "./split";

export interface PiecePlan {
  shell: EdgeShell;
  pieces: Piece[];
}

const EDGE_SPACE_END = /\s$/u;

const EDGE_SPACE_START = /^\s/u;

const UNSPACED_SENTENCE_END = /[。！？]$/u;

const UNSPACED_SCRIPT = /[\u3000-\u9fff\uff00-\uffef]/u;

function separatorBetween(previous: InlineNode[] | undefined, next: InlineNode[]): string {
  if (previous === undefined) return "";

  const last = previous.at(-1);
  const first = next[0];
  const spaceBefore = last?.kind === "text" && EDGE_SPACE_END.test(last.text);
  const spaceAfter = first?.kind === "text" && EDGE_SPACE_START.test(first.text);

  return spaceBefore || spaceAfter ? " " : "";
}

function piecesOf(group: SegmentGroup, parts: InlineNode[][]): Piece[] {
  return parts.map((nodes, index) => ({
    group,
    nodes,
    markup: toMarkup(withoutEmptyGroups(nodes)),
    separator: separatorBetween(parts[index - 1], nodes),
    shortening: parts.length === 1 ? group.shortening : undefined,
  }));
}

export function planPieces(
  group: SegmentGroup,
  maxTokens: number,
): Result<PiecePlan, SegmentFailureCode> {
  return parseMarkup(group.markup)
    .flatMap((nodes) => {
      const { shell, core } = peelEdges(nodes);

      return splitNodes(core, maxTokens).map((parts) => ({
        shell,
        pieces: piecesOf(group, parts),
      }));
    })
    .mapError((error): SegmentFailureCode => error.code);
}

export function rewrapped(shell: EdgeShell, markup: string): PieceResult {
  if (shell.length === 0) return Result.ok(markup);

  return parseMarkup(markup)
    .map((nodes) => toMarkup(rewrapEdges(shell, nodes)))
    .mapError((error): SegmentFailureCode => error.code);
}

function separatorAfter(previous: Piece | undefined, before: string, after: string): string {
  if (previous === undefined || !UNSPACED_SENTENCE_END.test(previous.markup)) return "";

  const isUnspaced = [before.at(-1), after.at(0)].some((edge) => UNSPACED_SCRIPT.test(edge ?? ""));

  return isUnspaced ? "" : " ";
}

export function joinedMarkup({ shell, pieces }: PiecePlan, translations: string[]): PieceResult {
  let joined = "";

  for (const [index, piece] of pieces.entries()) {
    const text = (translations[index] ?? "").trim();
    const separator = piece.separator || separatorAfter(pieces[index - 1], joined, text);

    joined += separator + text;
  }

  return rewrapped(shell, joined);
}
