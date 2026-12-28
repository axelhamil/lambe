import type { BlockTranslation } from "@lambe/translation/domain/text/block-translation";
import { cleanText } from "@lambe/translation/domain/text/clean-text";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";

export type LabelPlace = "title" | "placeholder" | "value";

export const LABEL_ATTRIBUTES = ["placeholder", "value", "type", "name"];

const PLACEHOLDER_SELECTOR = "input[placeholder], textarea[placeholder]";

const BUTTON_SELECTOR = 'input[type="submit"], input[type="button"], input[type="reset"]';

const SENT_WITH_THE_FORM_SELECTOR = '[name]:not([name=""])';

export const LABEL_SELECTOR = `title, ${PLACEHOLDER_SELECTOR}, ${BUTTON_SELECTOR}`;

const LINE_BREAK = /\r?\n/;

export const titleOf = (doc: Document): Element | null => doc.head?.querySelector("title") ?? null;

function loneText(element: Element): Text | undefined {
  const [only, ...others] = element.childNodes;

  return only instanceof Text && others.length === 0 ? only : undefined;
}

export function placeOf(element: Element): LabelPlace | undefined {
  if (element.localName === "title")
    return element === titleOf(element.ownerDocument) ? "title" : undefined;

  if (element.matches(BUTTON_SELECTOR))
    return element.matches(SENT_WITH_THE_FORM_SELECTOR) ? undefined : "value";

  return element.matches(PLACEHOLDER_SELECTOR) ? "placeholder" : undefined;
}

export function readPlace(element: Element, place: LabelPlace): string | undefined {
  if (place === "title") return loneText(element)?.data;

  return element.getAttribute(place) ?? undefined;
}

export function writePlace(element: Element, place: LabelPlace, text: string): void {
  if (place !== "title") {
    element.setAttribute(place, text);

    return;
  }

  const title = loneText(element);

  if (title) title.data = text;
}

function lineNodes(text: string, index: number): InlineNode[] {
  const nodes: InlineNode[] = text === "" ? [] : [{ kind: "text", text }];

  return index === 0 ? nodes : [{ kind: "atom", key: index }, ...nodes];
}

export function nodesOf(element: Element, source: string): InlineNode[] {
  if (element.localName !== "textarea") return [{ kind: "text", text: cleanText(source) }];

  return source.split(LINE_BREAK).flatMap((line, index) => lineNodes(cleanText(line), index));
}

function writtenText(nodes: InlineNode[], textAt: (own: string) => string): string {
  return nodes
    .map((node) => {
      if (node.kind === "text") return textAt(node.text);

      return node.kind === "atom" ? "\n" : writtenText(node.children, textAt);
    })
    .join("");
}

export function translatedText(source: InlineNode[], translation: BlockTranslation): string {
  if (translation.kind === "structured")
    return writtenText(translation.nodes, (own) => own.trim()).trim();

  const texts = [...translation.texts];

  return writtenText(source, (own) => (texts.shift() ?? own).trim()).trim();
}
