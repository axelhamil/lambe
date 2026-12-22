import type { ReadBlock } from "./block-reader";

const displayOf = (element: Element): string =>
  element.ownerDocument.defaultView?.getComputedStyle(element).display ?? "";

const isBlankText = (node: Node): boolean =>
  !(node instanceof Element) && (node.nodeValue ?? "").trim() === "";

function firstShown(nodes: Iterable<Node>): Node | undefined {
  for (const node of nodes) {
    if (isBlankText(node)) continue;

    if (!(node instanceof Element)) return node;

    const display = displayOf(node);

    if (display === "none") continue;

    if (display !== "contents") return node;

    const inner = firstShown(node.childNodes);

    if (inner) return inner;
  }

  return undefined;
}

function boxAround(node: Node): Element | null {
  let element = node instanceof Element ? node : node.parentElement;

  while (element?.parentElement && displayOf(element) === "contents") {
    element = element.parentElement;
  }

  return element;
}

export function watchTarget(read: ReadBlock): Element | null {
  const node = firstShown(read.scope) ?? read.textNodes.find((text) => !isBlankText(text));

  return node ? boxAround(node) : null;
}
