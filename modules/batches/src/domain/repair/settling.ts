import { textSlots } from "@lambe/translation/domain/text/block-translation";
import type { GroupNode, InlineNode } from "@lambe/translation/domain/text/inline-node";
import { toMarkup } from "@lambe/translation/domain/text/markup";

export const ROOT = "root";

export type Terms = ReadonlyMap<string, InlineNode[]>;

export type Placements = Map<string, string[]>;

export interface Settling {
  terms: Terms;
  lostTerms: string[];
  expected: Placements;
  answered: Placements;
  sources: Map<string, GroupNode>;
  kept: Set<string>;
  flaws: number;
}

export interface SourcePlace {
  node: InlineNode;
  index: number;
  parent: string;
  siblings: InlineNode[];
}

export const textOf = (nodes: InlineNode[]): string => textSlots(nodes).join("");

export const termOf = ({ children }: GroupNode): string => toMarkup(children);

export function holdsAtom(node: InlineNode): boolean {
  return node.kind === "atom" || (node.kind === "group" && node.children.some(holdsAtom));
}

export function placeholderId(node: InlineNode): string | undefined {
  if (node.kind === "atom") return `<x${node.key}/>`;

  if (node.kind === "group") return `<g${node.key}>`;

  return undefined;
}

export function collectPlacements(
  nodes: InlineNode[],
  parent: string = ROOT,
  placements: Placements = new Map(),
): Placements {
  for (const node of nodes) {
    const id = placeholderId(node);

    if (id === undefined) continue;

    placements.set(id, [...(placements.get(id) ?? []), parent]);

    if (node.kind === "group") collectPlacements(node.children, id, placements);
  }

  return placements;
}

export function sourcePlaces(nodes: InlineNode[], parent: string = ROOT): SourcePlace[] {
  return nodes.flatMap((node, index): SourcePlace[] => {
    if (node.kind === "text") return [];

    const place = { node, index, parent, siblings: nodes };

    return node.kind === "atom"
      ? [place]
      : [place, ...sourcePlaces(node.children, `<g${node.key}>`)];
  });
}

export function isLost({ node }: SourcePlace, { kept }: Settling): boolean {
  return !kept.has(placeholderId(node) ?? "");
}

export function canHold({ parent }: SourcePlace, { kept }: Settling): boolean {
  return parent === ROOT || kept.has(parent);
}

export function withChildren(
  nodes: InlineNode[],
  parent: string,
  update: (children: InlineNode[]) => InlineNode[],
): InlineNode[] {
  if (parent === ROOT) return update(nodes);

  const changed = nodes.map((node) => {
    if (node.kind !== "group") return node;

    const isParent = placeholderId(node) === parent;
    const children = isParent ? update(node.children) : withChildren(node.children, parent, update);

    return children === node.children ? node : { ...node, children };
  });

  return changed.every((node, index) => node === nodes[index]) ? nodes : changed;
}
