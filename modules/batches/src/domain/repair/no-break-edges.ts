import { appendNode, type InlineNode } from "@lambe/translation/domain/text/inline-node";

const NO_BREAK_SPACE = /[\u00a0\u202f]/;

interface Side {
  pattern: RegExp;
  join: (text: string, space: string) => string;
}

const START: Side = { pattern: /^\s+/u, join: (text, space) => `${space}${text}` };

const END: Side = { pattern: /\s+$/u, join: (text, space) => `${text}${space}` };

const placeholderOf = (node: InlineNode | undefined): string =>
  node === undefined || node.kind === "text" ? "" : `${node.kind}${node.key}`;

const joined = (nodes: InlineNode[]): InlineNode[] => nodes.reduce(appendNode, []);

function noBreakEdge(node: InlineNode | undefined, edge: RegExp): string | undefined {
  const space = node?.kind === "text" ? edge.exec(node.text)?.[0] : undefined;

  return space !== undefined && NO_BREAK_SPACE.test(space) ? space : undefined;
}

function edgesOf(nodes: InlineNode[]): { before: Map<string, string>; after: Map<string, string> } {
  const before = new Map<string, string>();
  const after = new Map<string, string>();

  nodes.forEach((node, index) => {
    const leading = noBreakEdge(node, START.pattern);
    const trailing = noBreakEdge(node, END.pattern);

    if (leading !== undefined) before.set(placeholderOf(nodes[index - 1]), leading);

    if (trailing !== undefined) after.set(placeholderOf(nodes[index + 1]), trailing);
  });

  return { before, after };
}

function fit(
  text: string,
  { pattern, join }: Side,
  neighbour: string,
  spaces: Map<string, string>,
): string {
  const space = spaces.get(neighbour);

  if (space === undefined) return text;

  if (pattern.test(text)) return text.replace(pattern, space);

  return neighbour === "" ? join(text, space) : text;
}

function childrenOf(nodes: InlineNode[], key: number): InlineNode[] {
  for (const node of nodes) {
    if (node.kind !== "group") continue;

    if (node.key === key) return node.children;

    const inside = childrenOf(node.children, key);

    if (inside.length > 0) return inside;
  }

  return [];
}

function keepWithin(
  page: InlineNode[],
  source: InlineNode[],
  translated: InlineNode[],
): InlineNode[] {
  const { before, after } = edgesOf(joined(source));

  return joined(translated).map((node, index, nodes) => {
    if (node.kind === "atom") return node;

    if (node.kind === "group")
      return { ...node, children: keepWithin(page, childrenOf(page, node.key), node.children) };

    const started = fit(node.text, START, placeholderOf(nodes[index - 1]), before);

    return { ...node, text: fit(started, END, placeholderOf(nodes[index + 1]), after) };
  });
}

export function keepNoBreakEdges(source: InlineNode[], translated: InlineNode[]): InlineNode[] {
  return keepWithin(source, source, translated);
}
