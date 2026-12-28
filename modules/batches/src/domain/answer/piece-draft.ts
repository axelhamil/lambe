import { Option } from "@lambe/kernel/option";
import { plainMarkup } from "@lambe/translation/domain/text/markup";
import { parseTolerant } from "@lambe/translation/domain/text/tolerant-markup";
import type { WrittenLine } from "../piece/batch-format";
import { draftText } from "../piece/draft-text";
import type { Piece } from "../piece/piece";
import { earlyMarkup } from "./piece-reading";

const LONG_TEXT = 120;

function longTextOf({ nodes }: Piece): Option<string> {
  const [only] = nodes;

  if (nodes.length !== 1 || only?.kind !== "text") return Option.none();

  return Option.some(only.text).filter((text) => text.length >= LONG_TEXT);
}

function plainTextIn(written: string): Option<string> {
  const [only, ...others] = parseTolerant(written);

  if (only?.kind !== "text" || others.length > 0 || written.includes("<")) return Option.none();

  return Option.some(only.text);
}

export function draftOf(piece: Piece, { text, isWhole }: WrittenLine): Option<string> {
  if (isWhole)
    return earlyMarkup(piece, text).match({
      ok: (markup) => Option.some(markup),
      fail: () => Option.none<string>(),
    });

  return plainTextIn(text)
    .flatMap((written) => longTextOf(piece).flatMap((source) => draftText(source, written)))
    .map((draft) => plainMarkup(draft));
}
