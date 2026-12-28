import { Result } from "@lambe/kernel/result";
import { letterCount } from "@lambe/translation/domain/text/block-translation";
import {
  appendNode,
  type GroupNode,
  type InlineNode,
} from "@lambe/translation/domain/text/inline-node";
import { type MarkupError, markupError } from "@lambe/translation/domain/text/markup";
import { isGluedAtom } from "@lambe/translation/domain/text/sentences";
import { restoreAtom } from "./atom-reinsertion";
import { giveBackWords, restoreLostGroups } from "./lost-groups";
import {
  canHold,
  collectPlacements,
  isLost,
  type Placements,
  placeholderId,
  ROOT,
  type Settling,
  type SourcePlace,
  sourcePlaces,
  type Terms,
  withChildren,
} from "./settling";

export interface Settled {
  nodes: InlineNode[];
  flaws: number;
  lostTerms: string[];
}

const NO_TERMS: Terms = new Map();

function withoutLeadingPhantomAtom(expected: Placements, translated: InlineNode[]): InlineNode[] {
  const [head, next, ...rest] = translated;

  if (head?.kind !== "atom" || expected.has(`<x${head.key}/>`)) return translated;

  if (next?.kind !== "text") return translated.slice(1);

  const text = next.text.trimStart();

  return text === "" ? rest : [{ kind: "text", text }, ...rest];
}

function sourceGroups(nodes: InlineNode[]): [string, GroupNode][] {
  return nodes.flatMap((node): [string, GroupNode][] =>
    node.kind === "group" ? [[`<g${node.key}>`, node], ...sourceGroups(node.children)] : [],
  );
}

function isLoneAtomGroup(node: InlineNode | undefined, { sources }: Settling): boolean {
  const source = node && sources.get(placeholderId(node) ?? "");

  return source !== undefined && letterCount(source.children) === 0;
}

function wrappedAtom(
  node: InlineNode,
  parent: string,
  { expected, answered, sources, kept }: Settling,
): InlineNode[] {
  const home = expected.get(placeholderId(node) ?? "")?.[0] ?? "";
  const group = sources.get(home);

  if (group === undefined || kept.has(home) || answered.has(home)) return [];

  if (expected.get(home)?.[0] !== parent) return [];

  kept.add(home);

  return [{ ...group, children: [node] }];
}

function settleAtom(node: InlineNode, parent: string, settling: Settling): InlineNode[] {
  const id = placeholderId(node) ?? "";
  const isExtra = settling.kept.has(id) || !settling.expected.has(id);
  const inPlace = !isExtra && settling.expected.get(id)?.[0] === parent;
  const settled = isExtra || inPlace ? [] : wrappedAtom(node, parent, settling);

  if (inPlace || settled.length > 0) settling.kept.add(id);

  if (isExtra || (!inPlace && !isLoneAtomGroup(settled[0], settling))) settling.flaws += 1;

  return inPlace ? [node] : settled;
}

const OPEN_END = /(?:^|\s)$/u;

const CLOSING_START = /^\s*(?:[\s.,;:!?)]|$)/u;

function appendSettled(nodes: InlineNode[], node: InlineNode): InlineNode[] {
  const last = nodes.at(-1);

  if (last?.kind !== "text" || node.kind !== "text") return appendNode(nodes, node);

  const doubled = OPEN_END.test(last.text) && CLOSING_START.test(node.text);
  const text = doubled ? last.text.trimEnd() + node.text : last.text + node.text;

  return [...nodes.slice(0, -1), { kind: "text", text }];
}

function settleNodes(nodes: InlineNode[], parent: string, settling: Settling): InlineNode[] {
  return nodes
    .flatMap((node): InlineNode[] => {
      if (node.kind === "text") return [node];

      if (node.kind === "atom") return settleAtom(node, parent, settling);

      const id = placeholderId(node) ?? "";
      const inPlace = settling.expected.get(id)?.[0] === parent && !settling.kept.has(id);

      if (!inPlace) return settleNodes(node.children, parent, settling);

      settling.kept.add(id);

      return [{ ...node, children: settleNodes(node.children, id, settling) }];
    })
    .reduce(appendSettled, []);
}

function hasSurePlace({ siblings, index }: SourcePlace): boolean {
  const next = siblings[index + 1];

  if (index === 0) return next?.kind === "text" && /^\S/u.test(next.text);

  return isGluedAtom(siblings, index);
}

function restoreLostAtoms(
  places: SourcePlace[],
  settled: InlineNode[],
  settling: Settling,
): InlineNode[] {
  let restored = settled;

  for (const place of places) {
    const { node, parent, siblings } = place;

    if (node.kind !== "atom" || !isLost(place, settling)) continue;

    if (!canHold(place, settling) || !hasSurePlace(place)) settling.flaws += 1;

    if (!canHold(place, settling)) continue;

    restored = withChildren(restored, parent, (children) =>
      restoreAtom(siblings, node.key, children),
    );
  }

  return restored;
}

export function missingGroups(source: InlineNode[], translated: InlineNode[]): number {
  const present = collectPlacements(translated);

  return [...collectPlacements(source).keys()].filter(
    (id) => id.startsWith("<g") && !present.has(id),
  ).length;
}

export function settleAgainstSource(
  source: InlineNode[],
  answer: InlineNode[],
  terms: Terms = NO_TERMS,
): Result<Settled, MarkupError> {
  const expected = collectPlacements(source);
  const settling: Settling = {
    terms,
    lostTerms: [],
    expected,
    answered: collectPlacements(answer),
    sources: new Map(sourceGroups(source)),
    kept: new Set(),
    flaws: 0,
  };
  const settled = settleNodes(withoutLeadingPhantomAtom(expected, answer), ROOT, settling);
  const places = sourcePlaces(source);
  const given = giveBackWords(places, settled, settling);
  const nodes = restoreLostAtoms(places, restoreLostGroups(places, given, settling), settling);

  if (letterCount(source) > 0 && letterCount(nodes) === 0)
    return Result.fail(markupError("TRANSLATION_EMPTY", "The translation has no text."));

  return Result.ok({ nodes, flaws: settling.flaws, lostTerms: settling.lostTerms });
}
