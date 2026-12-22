import type { Layout } from "./page-layout";

export const COPY_TAG = "lambe-original";

const LEFT_OUT_SELECTOR =
  "audio, canvas, embed, iframe, input, link, noscript, object, script, select, style, template, textarea, video";

const PICTURE_SELECTOR = "img, picture, svg";

const TALLEST_ICON = 48;

const PAGE_WIDE_NAMES = ["id", "name"];

const isLeftOut = (element: Element): boolean =>
  element.matches(LEFT_OUT_SELECTOR) ||
  (element.matches(PICTURE_SELECTOR) && element.getBoundingClientRect().height > TALLEST_ICON);

const runsCode = (element: Element): boolean =>
  element instanceof HTMLElement &&
  (element.localName === "button" || element.localName.includes("-"));

function shellOf(element: Element): Node {
  if (runsCode(element)) return element.ownerDocument.createElement("span");

  const shell = element.cloneNode(false);

  if (shell instanceof Element) for (const name of PAGE_WIDE_NAMES) shell.removeAttribute(name);

  return shell;
}

export function fillWithOriginal(copy: HTMLElement, { arrangements, data }: Layout): void {
  const contents = new Map(arrangements.map(({ parent, nodes }) => [parent, nodes]));

  const copiesOf = (node: Node): Node[] => {
    if (node instanceof Text)
      return [node.ownerDocument.createTextNode(data.get(node) ?? node.data)];

    if (!(node instanceof Element) || isLeftOut(node)) return [];

    const shell = shellOf(node);

    for (const child of contents.get(node) ?? node.childNodes)
      for (const copied of copiesOf(child)) shell.appendChild(copied);

    return [shell];
  };

  copy.append(...(arrangements[0]?.nodes ?? []).flatMap(copiesOf));
}
