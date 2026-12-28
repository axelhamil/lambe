import { textSlots } from "@lambe/translation/domain/text/block-translation";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";

const CLOSERS = "[\\s)\\]}»”’\"'）】」』]*";

const OPEN_END = new RegExp(`[\\p{L}\\p{M}\\p{N}\\p{S}%#]${CLOSERS}$`, "u");

const FINAL_STOP = new RegExp(`\\s*[.。．｡।](${CLOSERS})$`, "u");

const LONE_FINAL_STOP = new RegExp(`[^.!?…。！？\\s]${FINAL_STOP.source}`, "u");

const LATIN_STOP = new RegExp(`\\.${CLOSERS}$`, "u");

const LAST_WORD = new RegExp(`([\\p{L}\\p{M}\\p{N}]+)\\.?${CLOSERS}$`, "u");

const SPELLED_WITH_DOTS = /(?<!\p{L})\p{L}\.\s?\p{L}{1,4}$/u;

const INITIAL = /(?<!\p{L})\p{Lu}$/u;

const DIGIT_END = /\p{N}$/u;

const SENTENCE_BREAK = /[.!?]\s+\p{Lu}/gu;

const ABBREVIATIONS = new Set(
  "etc ecc usw bzw osv itd itp др vb vs cf env approx inc ltd corp jr sr dept vol fig chap tel tél mme dr prof st".split(
    " ",
  ),
);

const textOf = (nodes: InlineNode[]): string => textSlots(nodes).join("");

const lastWordOf = (text: string): string => LAST_WORD.exec(text)?.[1]?.toLowerCase() ?? "";

const breaksIn = (text: string): number => text.match(SENTENCE_BREAK)?.length ?? 0;

function stopBelongsToTheWord(source: string, translated: string): boolean {
  if (!LATIN_STOP.test(translated)) return false;

  const word = lastWordOf(translated);
  const written = translated.replace(FINAL_STOP, "");

  if (ABBREVIATIONS.has(word) || SPELLED_WITH_DOTS.test(written)) return true;

  if (word === lastWordOf(source)) return false;

  return INITIAL.test(written) || DIGIT_END.test(written);
}

function hasAddedStop(source: string, translated: string): boolean {
  if (!OPEN_END.test(source) || !LONE_FINAL_STOP.test(translated)) return false;

  if (breaksIn(translated) > breaksIn(source)) return false;

  return !stopBelongsToTheWord(source, translated);
}

function withoutFinalStop(nodes: InlineNode[]): InlineNode[] {
  const at = nodes.findLastIndex((node) => textOf([node]).trim() !== "");
  const last = nodes[at];

  if (last === undefined || last.kind === "atom") return nodes;

  const cut: InlineNode =
    last.kind === "text"
      ? { ...last, text: last.text.replace(FINAL_STOP, "$1") }
      : { ...last, children: withoutFinalStop(last.children) };

  return nodes.with(at, cut);
}

export function withoutAddedStop(source: InlineNode[], translated: InlineNode[]): InlineNode[] {
  return hasAddedStop(textOf(source), textOf(translated))
    ? withoutFinalStop(translated)
    : translated;
}
