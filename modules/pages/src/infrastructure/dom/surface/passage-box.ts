import type { ReadBlock } from "../reading/read-block";

export interface PagePoint {
  x: number;
  y: number;
}

export function boxOf(read: ReadBlock, copy: Element | undefined): DOMRect | undefined {
  const parent = read.scope.find((node) => node.isConnected)?.parentNode;
  const nodes = [...(parent?.childNodes ?? [])].filter((node) => read.scope.includes(node));
  const [first] = nodes;
  const last = nodes.at(-1);

  if (!first || !last) return undefined;

  const range = first.ownerDocument?.createRange();

  range?.setStartBefore(copy ?? first);
  range?.setEndAfter(last);

  return range?.getBoundingClientRect();
}

export function holds(box: DOMRect | undefined, { x, y }: PagePoint): boolean {
  if (!box) return false;

  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}
