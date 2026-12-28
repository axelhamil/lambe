import { type Surroundings, surroundingsOf } from "@lambe/translation/domain/contract/surroundings";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import type { ReadBlock } from "../reading/block-reader";

const HEADING_SELECTOR = "h1, h2, h3, h4, h5, h6, [role=heading]";

interface Neighbour {
  anchor: Node;
  nodes: InlineNode[];
}

const anchorOf = (scope: Node[]): Node | undefined => scope.find(({ isConnected }) => isConnected);

const isHeading = (anchor: Node): boolean =>
  Boolean(anchor.parentElement?.closest(HEADING_SELECTOR));

function isBefore(node: Node, other: Node): boolean {
  const position = other.compareDocumentPosition(node);

  return (
    (position & Node.DOCUMENT_POSITION_PRECEDING) !== 0 &&
    (position & Node.DOCUMENT_POSITION_DISCONNECTED) === 0
  );
}

export function readSurroundings(read: ReadBlock, reads: Iterable<ReadBlock>): Surroundings {
  const own = anchorOf(read.scope);
  let section: Neighbour | undefined;
  let previous: Neighbour | undefined;

  if (own === undefined) return surroundingsOf([], []);

  for (const { block, scope } of reads) {
    const anchor = anchorOf(scope);

    if (anchor === undefined || block.role !== read.block.role || !isBefore(anchor, own)) continue;

    const neighbour = { anchor, nodes: block.nodes };

    if (isHeading(anchor)) {
      if (section === undefined || isBefore(section.anchor, anchor)) section = neighbour;
    } else if (previous === undefined || isBefore(previous.anchor, anchor)) previous = neighbour;
  }

  const isInSection =
    !isHeading(own) &&
    previous &&
    (section === undefined || isBefore(section.anchor, previous.anchor));

  return surroundingsOf(section?.nodes ?? [], isInSection ? (previous?.nodes ?? []) : []);
}
