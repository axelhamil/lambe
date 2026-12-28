import { flatClosest, flatContains, openRootOf, slotOf, slottedNodes } from "./flat-tree";
import { EXCLUDED_SELECTOR } from "./protected-nodes";

const FLOWING = /^(?:static|relative|sticky)?$/;

const PLAIN_INLINE = /^(?:inline)?$/;

const NOT_A_BLOCK = /^(?:none$|contents$|inline|ruby)/;

export const isNamedSlotContent = (el: Element): boolean => (el.assignedSlot?.name ?? "") !== "";

export const showsAnotherTree = (el: Element): boolean =>
  openRootOf(el) !== null || slottedNodes(el).length > 0;

const isShown = (node: Node): boolean =>
  node instanceof Element || (node instanceof Text && node.data.trim() !== "");

function slotsIntoBlock(host: Element, blocks: string): boolean {
  return [...host.childNodes].filter(isShown).some((node) => {
    const slot = slotOf(node);
    const block = slot && flatClosest(slot, blocks);

    return block ? !flatContains(block, host) : false;
  });
}

export function isBlockHost(el: Element, blocks: string): boolean {
  const style = openRootOf(el) && el.ownerDocument.defaultView?.getComputedStyle(el);

  if (!style || !FLOWING.test(style.position)) return false;

  if (PLAIN_INLINE.test(style.display)) return slotsIntoBlock(el, blocks);

  return !NOT_A_BLOCK.test(style.display);
}

export function readsInPlace(host: Element): boolean {
  const slots = new Set([...host.childNodes].filter(isShown).map(slotOf));
  const [slot] = slots;

  return slots.size === 1 && slot?.name === "" && !slot.closest(EXCLUDED_SELECTOR);
}

export function hostReadingSlot(slot: Element): Element | null {
  const host = slottedNodes(slot)[0]?.parentElement;

  return host && readsInPlace(host) ? host : null;
}

export function boundariesIn(node: Node): Element[] {
  if (!(node instanceof Element)) return [];

  return [node, ...node.querySelectorAll("*")].filter(showsAnotherTree);
}
