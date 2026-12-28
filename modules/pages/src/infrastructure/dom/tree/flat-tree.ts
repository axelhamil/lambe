const OWN_ELEMENT = /^lambe-/;

const documentsWithOpenRoots = new WeakSet<Document>();

export function openRootOf(node: Node): ShadowRoot | null {
  if (!(node instanceof Element) || !node.shadowRoot) return null;

  if (OWN_ELEMENT.test(node.localName)) return null;

  documentsWithOpenRoots.add(node.ownerDocument);

  return node.shadowRoot;
}

export const slottedNodes = (node: Node): Node[] =>
  node instanceof HTMLSlotElement ? node.assignedNodes() : [];

export const slotOf = (node: Node): HTMLSlotElement | null =>
  node instanceof Element || node instanceof Text ? node.assignedSlot : null;

export function flatChildren(node: Node): Node[] {
  const slotted = slottedNodes(node);

  return slotted.length > 0 ? slotted : [...(openRootOf(node) ?? node).childNodes];
}

export function flatParent(node: Node): Element | null {
  const parent = node instanceof ShadowRoot ? node : node.parentNode;

  return slotOf(node) ?? (parent instanceof ShadowRoot ? parent.host : node.parentElement);
}

const isInOneTree = (element: Element): boolean =>
  !documentsWithOpenRoots.has(element.ownerDocument) &&
  !(element.getRootNode() instanceof ShadowRoot);

function edgeOfTree(element: Element): Element | null {
  for (let el: Element | null = element; el; el = el.parentElement)
    if (el.assignedSlot || !el.parentElement) return el;

  return null;
}

export function flatClosest(element: Element, selector: string): Element | null {
  const found = element.closest(selector);

  if (found === element || isInOneTree(element)) return found;

  const edge = edgeOfTree(element);

  if (!edge || (found && edge.contains(found))) return found;

  const above = flatParent(edge);

  return above && flatClosest(above, selector);
}

export function closestAround(text: Text, selector: string): Element | null {
  const parent = flatParent(text);

  return parent && flatClosest(parent, selector);
}

export function flatContains(outer: Element, inner: Element): boolean {
  for (let el: Element | null = inner; el; el = flatParent(el)) if (el === outer) return true;

  return false;
}

export function boxParent(node: Node): Element | null {
  let parent = flatParent(node);

  while (parent?.localName === "slot") parent = flatParent(parent);

  return parent;
}

export function innerSlots(node: Node): Element[] {
  const root = node instanceof ShadowRoot ? node : openRootOf(node);

  return root ? [...root.querySelectorAll("slot")] : [];
}

export function deepElementAt(doc: Document, x: number, y: number): Element | null {
  let hit = doc.elementFromPoint(x, y);

  for (let root = hit && openRootOf(hit); root; root = hit && openRootOf(hit)) {
    const inner = root.elementFromPoint(x, y);

    if (!inner || inner === hit || !root.contains(inner)) return hit;

    hit = inner;
  }

  return hit;
}

export function isInsideOneOf(outers: ReadonlySet<Element>, inner: Element | null): boolean {
  for (let el = inner; el; el = flatParent(el)) if (outers.has(el)) return true;

  return false;
}
