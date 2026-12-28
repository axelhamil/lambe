import type { InlineNode, TextNode } from "@lambe/translation/domain/text/inline-node";

export interface TermPlace {
  index: number;
  start: number;
  end: number;
}

const UNSPACED_SCRIPT = /[\u3000-\u9fff\uff00-\uffef]/u;

const REGEXP_SIGNS = /[.*+?^${}()|[\]\\]/g;

const SHORT_FIRST_WORD = /^\p{L}{1,3}(?:'|\s+)(?=\S{3})/u;

const EDGE_MARKS = /^[\s"'«»“”.,;:]+|[\s"'«»“”.,;:]+$/gu;

const SHORTEST_TERM = 3;

const LOOSE_FROM = 5;

const LONG_WORD = 9;

export function folded(text: string): string {
  return Array.from({ length: text.length }, (_, index) => {
    const character = text.charAt(index);

    if (character === "’") return "'";

    return character.normalize("NFD").charAt(0).toLowerCase();
  }).join("");
}

function exactly(word: string): string {
  return word.replace(REGEXP_SIGNS, "\\$&");
}

function loosely(word: string): string {
  if (word.length < LOOSE_FROM || UNSPACED_SCRIPT.test(word)) return exactly(word);

  const ending = word.length < LONG_WORD ? 2 : 3;

  return `${exactly(word.slice(0, -ending))}\\p{L}{0,${ending + 1}}`;
}

function patternOf(term: string, wordPattern: (word: string) => string): RegExp {
  const words = term.split(/\s+/u).map(wordPattern).join("\\s+");
  const isSpaced = (edge: string | undefined): boolean => !UNSPACED_SCRIPT.test(edge ?? "");
  const before = isSpaced(term.at(0)) ? "(?<![\\p{L}\\p{N}])" : "";
  const after = isSpaced(term.at(-1)) ? "(?![\\p{L}\\p{N}])" : "";

  return new RegExp(`${before}${words}${after}`, "gu");
}

const pluralOf = (word: string): string => `${exactly(word)}(?:e?s)?`;

export function wholeWords(term: string): RegExp {
  return patternOf(folded(term), pluralOf);
}

function placesOf(nodes: InlineNode[], pattern: RegExp): TermPlace[] {
  return nodes.flatMap((node, index) =>
    node.kind === "text"
      ? Array.from(folded(node.text).matchAll(pattern), (match) => ({
          index,
          start: match.index,
          end: match.index + match[0].length,
        }))
      : [],
  );
}

export function isSameTerm(text: string, term: string): boolean {
  const bare = (words: string): string => folded(words).replace(EDGE_MARKS, "");

  return bare(text) !== "" && bare(text) === bare(term);
}

function isLongEnough(term: string): boolean {
  return term.length >= SHORTEST_TERM || /\p{N}/u.test(term) || UNSPACED_SCRIPT.test(term);
}

export function placesOfTerm(nodes: InlineNode[], written: string): TermPlace[] {
  const term = folded(written).replace(EDGE_MARKS, "");
  const bare = term.replace(SHORT_FIRST_WORD, "");
  const patterns = [exactly, loosely].flatMap((wordPattern) =>
    [...new Set([term, bare])].filter(isLongEnough).map((words) => patternOf(words, wordPattern)),
  );

  for (const pattern of patterns) {
    const places = placesOf(nodes, pattern);

    if (places.length > 0) return places;
  }

  return [];
}

export function wrapPlace(
  nodes: InlineNode[],
  { index, start, end }: TermPlace,
  wrap: (words: TextNode) => InlineNode,
): InlineNode[] {
  const node = nodes[index];

  if (node?.kind !== "text") return nodes;

  const part = (text: string): TextNode[] => (text === "" ? [] : [{ kind: "text", text }]);

  return [
    ...nodes.slice(0, index),
    ...part(node.text.slice(0, start)),
    wrap({ kind: "text", text: node.text.slice(start, end) }),
    ...part(node.text.slice(end)),
    ...nodes.slice(index + 1),
  ];
}
