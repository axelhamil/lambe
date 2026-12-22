import { isUrl } from "@lambe/translation/domain/plain-text/address-text";

const RICH_CONTENT = [
  "[contenteditable=false]",
  "a[href]",
  "b, strong, i, em, u, s, del, mark, sub, sup, code, pre, kbd",
  "ul, ol, table, blockquote, h1, h2, h3, h4, h5, h6, hr",
  "img:not([class*=ProseMirror], .cm-widgetBuffer), video, audio, iframe, object, canvas, input",
].join(", ");

const INVISIBLE = /[\u200b\ufeff]/g;

const BLANKS = /[ \t\r\n]+/g;

function isInline(element: Element): boolean {
  return /^(?:inline|contents|none)/.test(getComputedStyle(element).display);
}

function textOf(node: Text): string {
  const parent = node.parentElement;
  const text = node.data.replaceAll(INVISIBLE, "");
  const keepsBlanks =
    parent !== null && /^(?:pre|break-spaces)/.test(getComputedStyle(parent).whiteSpace);

  return keepsBlanks ? text : text.replaceAll(BLANKS, " ");
}

function linesOf(element: Element): string[] {
  const lines = [""];
  let afterBlock = false;

  const write = ([first = "", ...others]: string[]): void => {
    if (afterBlock) lines.push("");

    afterBlock = false;
    lines.push(`${lines.pop() ?? ""}${first}`, ...others);
  };

  for (const child of element.childNodes) {
    if (child instanceof Text) {
      const text = textOf(child);
      const isBetweenBlocks = text.trim() === "" && (afterBlock || lines.join("") === "");

      if (!isBetweenBlocks) write(text.split("\n"));
    } else if (child instanceof HTMLBRElement) write(["", ""]);
    else if (child instanceof Element && isInline(child)) write(linesOf(child));
    else if (child instanceof Element) {
      if (lines.length > 1 || lines[0] !== "") afterBlock = true;

      write(linesOf(child));
      afterBlock = true;
    }
  }

  const endsWithBreak = element.lastChild instanceof HTMLBRElement && !isInline(element);

  return endsWithBreak && lines.length > 1 ? lines.slice(0, -1) : lines;
}

export function editorText(editor: Element): string {
  return linesOf(editor).join("\n");
}

function isBareLink(element: Element): boolean {
  return element.matches("a") && isUrl(element.textContent.trim());
}

export function holdsRichContent(editor: Element): boolean {
  return [...editor.querySelectorAll(RICH_CONTENT)].some((element) => !isBareLink(element));
}
