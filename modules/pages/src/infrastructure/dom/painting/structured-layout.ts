import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import type { ReadBlock } from "../reading/read-block";
import type { Arrangement, Layout } from "./page-layout";

function keptInPlace(original: Node[], placed: Node[], rest: Node[]): Node[] {
  return rest.reduce((nodes, node) => {
    const before = original
      .slice(0, original.indexOf(node))
      .findLast((candidate) => nodes.includes(candidate));
    const at = before === undefined ? 0 : nodes.indexOf(before) + 1;

    return [...nodes.slice(0, at), node, ...nodes.slice(at)];
  }, placed);
}

export class StructuredLayout {
  private readonly arrangements: Arrangement[] = [];
  private readonly data = new Map<Text, string>();
  private readonly visited = new Set<Node>();
  private readonly dropped: Node[] = [];
  private readonly carried = new Map<Node, Text>();
  readonly extras: Text[] = [];

  public constructor(
    private readonly doc: Document,
    private readonly read: ReadBlock,
    private readonly original: Layout,
    private readonly parked: WeakSet<Node>,
  ) {
    for (const [node, carrier] of read.carriers) {
      if (node instanceof Text && !read.inert.has(node)) this.carried.set(carrier, node);
    }
  }

  public build(nodes: InlineNode[]): Layout {
    const scope = this.original.arrangements[0];

    for (const text of this.read.inert) this.data.set(text, "");

    if (scope) this.arrange(scope, nodes);

    return { arrangements: this.arrangements, data: this.data, dropped: this.dropped };
  }

  private arrange(container: Arrangement, children: InlineNode[]): void {
    const own = new Set(container.nodes);
    const pool = container.nodes.flatMap((node) => this.poolOf(node));
    const extras = new Set<Node>();
    const placed: Node[] = [];

    for (const child of children) {
      if (child.kind === "text") {
        const text = pool.shift() ?? this.extra(extras);
        this.data.set(text, child.text);
        placed.push(this.anchorOf(text));
        continue;
      }

      const node =
        child.kind === "atom" ? this.read.atoms.get(child.key) : this.read.groups.get(child.key);

      if (!node || this.visited.has(node)) continue;

      this.visited.add(node);

      if (own.has(this.anchorOf(node))) placed.push(this.anchorOf(node));

      if (child.kind === "group") this.arrangeGroup(node, child.children);
    }

    for (const text of pool) this.data.set(text, "");

    const placedSet = new Set(placed);
    const groups = new Set([...this.read.groups.values()].map((group) => this.anchorOf(group)));
    const unplaced = container.nodes.filter((node) => !placedSet.has(node));
    const dropped = unplaced.filter((node) => groups.has(node));
    const anchor = dropped.length === own.size ? dropped.shift() : undefined;
    const rest = unplaced.filter((node) => !groups.has(node) || node === anchor);

    if (anchor) this.empty(anchor);

    this.dropped.push(...dropped);

    this.arrangements.push({
      ...container,
      nodes: keptInPlace(container.nodes, placed, rest),
      extras,
    });
  }

  private empty(group: Node): void {
    for (const text of this.read.textNodes) if (group.contains(text)) this.data.set(text, "");
  }

  private poolOf(node: Node): Text[] {
    if (node instanceof Text) return this.read.inert.has(node) ? [] : [node];

    const carried = this.carried.get(node);

    return carried ? [carried] : [];
  }

  private anchorOf(node: Node): Node {
    return this.read.carriers.get(node) ?? node;
  }

  private arrangeGroup(group: Node, children: InlineNode[]): void {
    const container = this.original.arrangements.find(
      (arrangement) => arrangement.parent === group,
    );

    if (container) this.arrange(container, children);
  }

  private extra(extras: Set<Node>): Text {
    const text = this.doc.createTextNode("");
    this.extras.push(text);
    this.parked.add(text);
    extras.add(text);

    return text;
  }
}
