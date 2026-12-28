import { slottedNodes } from "../tree/flat-tree";
import { isKept } from "../tree/protected-nodes";
import { hostReadingSlot, isBlockHost, isNamedSlotContent } from "../tree/shadow-content";

const BLOCK_TAGS = [
  "address",
  "article",
  "aside",
  "blockquote",
  "body",
  "caption",
  "dd",
  "details",
  "dialog",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "head",
  "header",
  "hgroup",
  "hr",
  "html",
  "legend",
  "li",
  "main",
  "menu",
  "nav",
  "ol",
  "optgroup",
  "option",
  "p",
  "pre",
  "section",
  "summary",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "ul",
];

const BLOCK_TAG_SET = new Set(BLOCK_TAGS);

const BLOCK_SELECTOR = BLOCK_TAGS.join(", ");

export const SKIPPED_CONTAINERS = new Set(["head", "template", "datalist", "option"]);

export const SKIPPED_SELECTOR = [...SKIPPED_CONTAINERS].join(", ");

export const holdsBlocks = (el: Element): boolean =>
  BLOCK_TAG_SET.has(el.localName) || el.querySelector(BLOCK_SELECTOR) !== null;

export const isReadAlone = (el: Element): boolean => holdsBlocks(el) || isNamedSlotContent(el);

function startsBlock(el: Element): boolean {
  if (BLOCK_TAG_SET.has(el.localName) || SKIPPED_CONTAINERS.has(el.localName)) return true;

  if (isKept(el)) return false;

  if (slottedNodes(el).some((node) => node instanceof Element && startsBlock(node))) return true;

  return isBlockHost(el, BLOCK_SELECTOR) || el.querySelector(BLOCK_SELECTOR) !== null;
}

export const isBlockLike = (el: Element): boolean =>
  startsBlock(el) || (isNamedSlotContent(el) && !isKept(el));

export function hostReading(slot: Element): Element | null {
  const host = hostReadingSlot(slot);

  return host && !isBlockLike(host) ? host : null;
}
