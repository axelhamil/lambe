import type { GroupNode, InlineNode } from "./inline-node";
import { decodeEntities } from "./markup-entities";

const LOOSE_TAG_PATTERN = /<\s*(\/)?\s*([gx])\s*(\d+)\s*\/?\s*[>\])}]?/y;

interface OpenGroup {
  key: number;
  children: InlineNode[];
}

function appendLoose(target: InlineNode[], raw: string): void {
  if (raw === "") return;

  const text = decodeEntities(raw);
  const last = target.at(-1);

  if (last?.kind === "text") {
    last.text += text;

    return;
  }

  target.push({ kind: "text", text });
}

function unwrapInnermost(stack: OpenGroup[], root: InlineNode[]): void {
  const open = stack.pop();

  if (open === undefined) return;

  (stack.at(-1)?.children ?? root).push(...open.children);
}

function closedDepth(stack: OpenGroup[], key: number, rest: string): number {
  const depth = stack.findLastIndex((open) => open.key === key);
  const innermost = stack.at(-1);

  if (depth !== -1 || innermost === undefined) return depth;

  return rest.includes(`</g${innermost.key}>`) ? -1 : stack.length - 1;
}

function closeGroup(stack: OpenGroup[], root: InlineNode[], key: number, rest: string): void {
  const depth = closedDepth(stack, key, rest);

  if (depth === -1) return;

  while (stack.length > depth + 1) unwrapInnermost(stack, root);

  const open = stack.pop();

  if (open === undefined) return;

  const group: GroupNode = { kind: "group", key: open.key, children: open.children };
  (stack.at(-1)?.children ?? root).push(group);
}

function brokenCloseAt(stack: OpenGroup[], markup: string, from: number, to: number): number {
  const open = stack.at(-1);
  const at = markup.slice(from, to).search(/(?<=\S)>(?!\s*\d)/u);

  if (open === undefined || at === -1) return -1;

  return markup.includes(`</g${open.key}>`, from) ? -1 : from + at;
}

export function parseTolerant(markup: string): InlineNode[] {
  const root: InlineNode[] = [];
  const stack: OpenGroup[] = [];
  const current = (): InlineNode[] => stack.at(-1)?.children ?? root;
  let cursor = 0;

  while (cursor < markup.length) {
    const tagStart = markup.indexOf("<", cursor);

    const textEnd = tagStart === -1 ? markup.length : tagStart;
    const closedAt = brokenCloseAt(stack, markup, cursor, textEnd);

    if (closedAt !== -1) {
      appendLoose(current(), markup.slice(cursor, closedAt));
      closeGroup(stack, root, stack.at(-1)?.key ?? 0, "");
      cursor = closedAt + 1;
      continue;
    }

    appendLoose(current(), markup.slice(cursor, textEnd));

    if (tagStart === -1) break;

    LOOSE_TAG_PATTERN.lastIndex = tagStart;
    const tag = LOOSE_TAG_PATTERN.exec(markup);

    if (!tag) {
      appendLoose(current(), "<");
      cursor = tagStart + 1;
      continue;
    }

    const [whole, closing, kind, digits] = tag;
    const key = Number(digits);
    cursor = tagStart + whole.length;

    if (kind === "x") {
      if (closing === undefined) current().push({ kind: "atom", key });
      continue;
    }

    if (closing === undefined) {
      stack.push({ key, children: [] });
      continue;
    }

    closeGroup(stack, root, key, markup.slice(cursor));
  }

  while (stack.length > 0) unwrapInnermost(stack, root);

  return root;
}
