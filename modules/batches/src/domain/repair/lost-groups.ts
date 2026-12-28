import { letterCount } from "@lambe/translation/domain/text/block-translation";
import type {
  AtomNode,
  GroupNode,
  InlineNode,
  TextNode,
} from "@lambe/translation/domain/text/inline-node";
import { isSameTerm, placesOfTerm, type TermPlace, wrapPlace } from "../glossary/term-match";
import { restoreAtom } from "./atom-reinsertion";
import {
  canHold,
  collectPlacements,
  holdsAtom,
  isLost,
  placeholderId,
  type Settling,
  type SourcePlace,
  type Terms,
  termOf,
  textOf,
  withChildren,
} from "./settling";

interface LostGroup extends SourcePlace {
  node: GroupNode;
  twins: number;
}

function lostGroups(places: SourcePlace[], settling: Settling): LostGroup[] {
  const lost = places.flatMap((place) => {
    const { node } = place;

    return node.kind === "group" && isLost(place, settling) ? [{ ...place, node }] : [];
  });

  return lost
    .map((place) => ({
      ...place,
      twins: lost.filter(
        ({ node, parent }) => parent === place.parent && termOf(node) === termOf(place.node),
      ).length,
    }))
    .sort((left, right) => textOf([right.node]).length - textOf([left.node]).length);
}

const NAME_OR_NUMBER = /\p{Lu}|\p{Lo}|\p{N}/u;

function writtenTermsOf(group: GroupNode, terms: Terms): InlineNode[][] {
  if (group.children.some(holdsAtom)) return [];

  const asked = terms.get(termOf(group));
  const isCopied = NAME_OR_NUMBER.test(textOf(group.children));

  return [...(asked === undefined ? [] : [asked]), ...(isCopied ? [group.children] : [])];
}

function isOnWordsOf(node: InlineNode, group: GroupNode, settling: Settling): boolean {
  if (node.kind !== "group" || holdsAtom(node)) return false;

  const written = textOf(node.children);
  const own = settling.sources.get(`<g${node.key}>`);
  const isOwn = own !== undefined && isSameTerm(written, textOf(own.children));

  return (
    !isOwn &&
    writtenTermsOf(group, settling.terms).some((term) => isSameTerm(written, textOf(term)))
  );
}

function takeWords(children: InlineNode[], group: GroupNode, settling: Settling): InlineNode[] {
  const at = children.findIndex((node) => isOnWordsOf(node, group, settling));
  const wrong = children[at];

  if (wrong?.kind !== "group") return children;

  for (const id of collectPlacements([wrong]).keys()) settling.kept.delete(id);

  settling.kept.add(`<g${group.key}>`);

  return children.with(at, {
    ...group,
    children: [{ kind: "text", text: textOf(wrong.children) }],
  });
}

export function giveBackWords(
  places: SourcePlace[],
  settled: InlineNode[],
  settling: Settling,
): InlineNode[] {
  let given = settled;

  for (let turn = 0; turn < places.length; turn += 1) {
    const before = given;

    for (const { node: group, parent } of lostGroups(places, settling))
      given = withChildren(given, parent, (children) => takeWords(children, group, settling));

    if (given === before) break;
  }

  return given;
}

function wrapGroup(group: GroupNode, written: InlineNode[], words: TextNode): GroupNode {
  const isPlain = written.every(({ kind }) => kind === "text");
  const isCopied = textOf(written) === words.text;

  return { ...group, children: isPlain || !isCopied ? [words] : written };
}

function coversMoreThan(
  { node: group, siblings }: LostGroup,
  children: InlineNode[],
  { index, start, end }: TermPlace,
): boolean {
  if (letterCount(siblings) === letterCount([group])) return false;

  const text = textOf(children.slice(index, index + 1)).slice(start, end);

  return letterCount(children) === letterCount([{ kind: "text", text }]);
}

function wrapTerm(
  children: InlineNode[],
  place: LostGroup,
  written: InlineNode[],
): InlineNode[] | undefined {
  const { node: group, twins } = place;
  const places = placesOfTerm(children, textOf(written));
  const [first] = places;

  if (first === undefined || places.length !== twins) return undefined;

  if (coversMoreThan(place, children, first)) return undefined;

  return wrapPlace(children, first, (words) => wrapGroup(group, written, words));
}

const BRACKETED = /^\s*\[[\s\S]*\]\s*$/u;

function isEndNote({ node, index, siblings }: SourcePlace): boolean {
  if (node.kind !== "group" || !BRACKETED.test(textOf(node.children))) return false;

  const before = siblings[index - 1];

  return index === siblings.length - 1 && before?.kind === "text" && /\S$/u.test(before.text);
}

function addEndNote(
  children: InlineNode[],
  place: LostGroup,
  terms: Terms,
): InlineNode[] | undefined {
  const note = terms.get(termOf(place.node));

  if (note === undefined || !isEndNote(place)) return undefined;

  if (textOf(children).trimEnd().endsWith("]")) return undefined;

  return [...children, { ...place.node, children: note }];
}

function restoreGroupText(
  translated: InlineNode[],
  place: LostGroup,
  settling: Settling,
): InlineNode[] {
  return withChildren(translated, place.parent, (children) => {
    const [wrapped] = writtenTermsOf(place.node, settling.terms).flatMap((written) => {
      const nodes = wrapTerm(children, place, written);

      return nodes === undefined ? [] : [nodes];
    });
    const restored = wrapped ?? addEndNote(children, place, settling.terms);

    if (restored === undefined) return children;

    for (const id of collectPlacements(restored).keys()) settling.kept.add(id);

    return restored;
  });
}

function atomsOnly(nodes: InlineNode[], settling: Settling): InlineNode[] {
  return nodes.filter(holdsAtom).flatMap((node): InlineNode[] => {
    if (settling.kept.has(placeholderId(node) ?? "")) return [];

    if (node.kind !== "group") return [node];

    const children = atomsOnly(node.children, settling);

    return children.length === 0 ? [] : [{ ...node, children }];
  });
}

function restoreAtomsOf(
  translated: InlineNode[],
  { node: group, parent, siblings }: LostGroup,
  settling: Settling,
): InlineNode[] {
  const [shell] = atomsOnly([group], settling);

  if (shell === undefined) return translated;

  const stand: AtomNode = { kind: "atom", key: group.key };
  const row = siblings.map((node) => (node === group ? stand : node));

  for (const id of collectPlacements([shell]).keys()) settling.kept.add(id);

  return withChildren(translated, parent, (children) =>
    restoreAtom(row, group.key, children).map((node) =>
      node.kind === "atom" && node.key === group.key ? shell : node,
    ),
  );
}

function restoreGroup(
  translated: InlineNode[],
  place: LostGroup,
  settling: Settling,
): InlineNode[] {
  const { node: group } = place;
  const restored = restoreGroupText(translated, place, settling);

  if (settling.kept.has(`<g${group.key}>`)) return restored;

  settling.flaws += 1;

  if (!holdsAtom(group)) settling.lostTerms.push(termOf(group));

  return restoreAtomsOf(restored, place, settling);
}

export function restoreLostGroups(
  places: SourcePlace[],
  settled: InlineNode[],
  settling: Settling,
): InlineNode[] {
  const found = new Map<string, number>();
  let restored = settled;

  for (const place of lostGroups(places, settling)) {
    if (!isLost(place, settling)) continue;

    if (!canHold(place, settling)) {
      settling.flaws += 1;
      continue;
    }

    const row = `${place.parent} ${termOf(place.node)}`;
    const twins = place.twins - (found.get(row) ?? 0);

    restored = restoreGroup(restored, { ...place, twins }, settling);
    found.set(row, (found.get(row) ?? 0) + 1);
  }

  return restored;
}
