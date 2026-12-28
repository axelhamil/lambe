import { EXCLUDED_SELECTOR } from "../tree/protected-nodes";
import { MENU_SELECTOR } from "./menu-selector";

const MIN_PARAGRAPH_LENGTH = 25;

const MIN_PAGE_LENGTH = 140;

const MOST_OF_THE_TEXT = 0.6;

const SKIPPED_SELECTOR = `a, head, ${EXCLUDED_SELECTOR}, ${MENU_SELECTOR}`;

const PARAGRAPH_SELECTOR = "p, li, td, dd, blockquote";

function textWeights(body: Element): Map<Element, number> {
  const weights = new Map<Element, number>();
  const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_TEXT);

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const { length } = (node.nodeValue ?? "").trim();

    if (length < MIN_PARAGRAPH_LENGTH || node.parentElement?.closest(SKIPPED_SELECTOR)) continue;

    for (let el = node.parentElement; el && el !== body.parentElement; el = el.parentElement)
      weights.set(el, (weights.get(el) ?? 0) + length);
  }

  return weights;
}

export function findMainRegion(doc: Document): Element | undefined {
  const weights = textWeights(doc.body);
  const total = weights.get(doc.body) ?? 0;

  if (total < MIN_PAGE_LENGTH) return undefined;

  const heaviestInside = (region: Element): Element | undefined =>
    [...region.children].find(
      (child) =>
        !child.matches(PARAGRAPH_SELECTOR) && (weights.get(child) ?? 0) >= total * MOST_OF_THE_TEXT,
    );

  let region = doc.body;

  for (let inner = heaviestInside(region); inner; inner = heaviestInside(region)) {
    if (!(inner instanceof HTMLElement)) break;

    region = inner;
  }

  return region;
}

export function textLengthOf(elements: Iterable<Element>): number {
  return [...elements].reduce((sum, el) => sum + (el.textContent ?? "").trim().length, 0);
}
