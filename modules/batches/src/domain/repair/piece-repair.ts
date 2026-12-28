import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import { withoutEmptyGroups } from "@lambe/translation/domain/text/empty-groups";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { toMarkup } from "@lambe/translation/domain/text/markup";
import type { PieceReading } from "../answer/piece-reading";
import { isTagged, type Piece, type PieceResult } from "../piece/piece";
import { type Reading, unreadAnswer } from "./sentence-reading";

export interface Repair {
  piece: Piece;
  reading: Reading;
}

export interface Question {
  piece: Piece;
  nodes: InlineNode[];
}

export function repairOf(piece: Piece, reading: PieceReading): Option<Repair> {
  if (!isTagged(piece) || piece.shortening !== undefined) return Option.none();

  return reading.match({
    ok: (answer) => Option.some({ piece, reading: answer }).filter(() => answer.flaws > 0),
    fail: (code) =>
      code === "SEGMENT_TOO_LONG"
        ? Option.none<Repair>()
        : Option.some({ piece, reading: unreadAnswer(piece.nodes) }),
  });
}

export function questionPiece({ piece, nodes }: Question): Piece {
  return {
    group: piece.group,
    nodes,
    markup: toMarkup(withoutEmptyGroups(nodes)),
    separator: "",
    shortening: undefined,
  };
}

export function repairedResult({ nodes }: Reading): PieceResult {
  return nodes.length === 0 ? Result.fail("RESPONSE_MISSING_SEGMENT") : Result.ok(toMarkup(nodes));
}
