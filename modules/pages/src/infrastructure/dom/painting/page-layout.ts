import type { ReadBlock } from "../reading/read-block";

export interface Arrangement {
  parent: Node;
  nodes: Node[];
  extras: ReadonlySet<Node>;
}

export interface Layout {
  arrangements: Arrangement[];
  data: Map<Text, string>;
  dropped: Node[];
}

const NO_EXTRAS: ReadonlySet<Node> = new Set();

function rangeOf(scope: Node[]): Node[] {
  const [first] = scope;
  const last = scope.at(-1);
  const nodes: Node[] = [];

  for (let node: Node | null = first ?? null; node; node = node.nextSibling) {
    nodes.push(node);

    if (node === last) return nodes;
  }

  return [...(first?.parentNode?.childNodes ?? [])].filter((node) => scope.includes(node));
}

export function snapshot(read: ReadBlock): Layout {
  const data = new Map(read.textNodes.map((text): [Text, string] => [text, text.data]));

  if (read.commentAffixes.size > 0) return { arrangements: [], data, dropped: [] };

  const nodes = rangeOf(read.scope);
  const parent = nodes[0]?.parentNode;
  const groups = [...read.groups.values()].map(
    (group): Arrangement => ({
      parent: group,
      nodes: [...group.childNodes],
      extras: NO_EXTRAS,
    }),
  );

  if (!parent) return { arrangements: groups, data, dropped: [] };

  return { arrangements: [{ parent, nodes, extras: NO_EXTRAS }, ...groups], data, dropped: [] };
}

function referenceAfter(arrangement: Arrangement): Node | null | undefined {
  const { parent, nodes, extras } = arrangement;
  const members = new Set(nodes);
  const attached = nodes.filter((node) => node.parentNode === parent);

  if (!attached.some((node) => !extras.has(node))) return undefined;

  const last = [...parent.childNodes].findLast((child) => members.has(child));

  return last?.nextSibling ?? null;
}

function place(arrangement: Arrangement, parked: WeakSet<Node>): void {
  const { parent, nodes } = arrangement;
  let ref = referenceAfter(arrangement);

  if (ref === undefined) return;

  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = nodes[index];

    if (!node) continue;

    const reinsert = node.parentNode === null && parked.has(node);

    if (node.parentNode !== parent && !reinsert) continue;

    if (reinsert || node.nextSibling !== ref) parent.insertBefore(node, ref);

    parked.delete(node);
    ref = node;
  }
}

export function applyLayout(layout: Layout, parked: WeakSet<Node>): void {
  for (const [text, value] of layout.data) {
    if (text.data !== value) text.data = value;
  }

  for (const node of layout.dropped) {
    if (!node.parentNode) continue;

    node.parentNode.removeChild(node);
    parked.add(node);
  }

  for (const arrangement of layout.arrangements) place(arrangement, parked);
}
