import { appendNode, type InlineNode } from "@lambe/translation/domain/text/inline-node";
import { collectPlacements, placeholderId, textOf } from "./settling";

const STRAY_TAG = /<[^\p{L}\p{N}\s<>]{0,3}([gx]\d+)\s*\/?>/gu;

const NAMED_ENTITY = /&([a-z]+);/giu;

const ACCENTED = /^([a-z])(acute|grave|circ|uml|tilde|cedil|ring|caron)$/iu;

const ACCENTS: ReadonlyMap<string, string> = new Map([
  ["acute", "\u0301"],
  ["grave", "\u0300"],
  ["circ", "\u0302"],
  ["uml", "\u0308"],
  ["tilde", "\u0303"],
  ["cedil", "\u0327"],
  ["ring", "\u030a"],
  ["caron", "\u030c"],
]);

const SIGNS: ReadonlyMap<string, string> = new Map([
  ["laquo", "«"],
  ["raquo", "»"],
  ["lsquo", "‘"],
  ["rsquo", "’"],
  ["ldquo", "“"],
  ["rdquo", "”"],
  ["hellip", "…"],
  ["ndash", "\u2013"],
  ["mdash", "\u2014"],
  ["oelig", "œ"],
  ["OElig", "Œ"],
  ["aelig", "æ"],
  ["AElig", "Æ"],
  ["szlig", "ß"],
  ["oslash", "ø"],
  ["Oslash", "Ø"],
  ["euro", "€"],
  ["pound", "£"],
  ["deg", "°"],
  ["times", "×"],
  ["middot", "·"],
]);

function letterOf(name: string): string | undefined {
  const [, letter = "", accent = ""] = ACCENTED.exec(name) ?? [];
  const mark = ACCENTS.get(accent);

  return mark === undefined ? SIGNS.get(name) : `${letter}${mark}`.normalize("NFC");
}

function cleaned(text: string, source: string): string {
  const unlessGiven = (mark: string, shown: string): string =>
    source.includes(mark) ? mark : shown;

  return text
    .replace(STRAY_TAG, (tag) => unlessGiven(tag, ""))
    .replace(NAMED_ENTITY, (entity, name) => unlessGiven(entity, letterOf(name) ?? entity));
}

function mapTexts(nodes: InlineNode[], change: (text: string) => string): InlineNode[] {
  return nodes.map((node) => {
    if (node.kind === "text") return { ...node, text: change(node.text) };

    return node.kind === "group" ? { ...node, children: mapTexts(node.children, change) } : node;
  });
}

export function withoutStrayMarks(source: InlineNode[], written: InlineNode[]): InlineNode[] {
  const given = textOf(source);

  return mapTexts(written, (text) => cleaned(text, given));
}

function tagsIn(markup: string): string[] {
  return [...markup.matchAll(STRAY_TAG)].flatMap(([, tag]) => tag ?? []);
}

export function inventsTags(source: string, written: string): boolean {
  const given = tagsIn(source);

  return tagsIn(written).some((tag) => !given.includes(tag));
}

export function withKnownTags(source: InlineNode[], written: InlineNode[]): InlineNode[] {
  const known = collectPlacements(source);
  const kept = (nodes: InlineNode[]): InlineNode[] =>
    nodes
      .flatMap((node) => {
        const isKnown = node.kind === "text" || known.has(placeholderId(node) ?? "");

        if (node.kind !== "group") return isKnown ? [node] : [];

        const children = kept(node.children);

        return isKnown ? [{ ...node, children }] : children;
      })
      .reduce(appendNode, []);

  return kept(written);
}
