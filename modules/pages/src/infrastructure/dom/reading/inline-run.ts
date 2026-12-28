import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { openRootOf } from "../tree/flat-tree";
import { isKept } from "../tree/protected-nodes";
import { readsInPlace, showsAnotherTree } from "../tree/shadow-content";
import { hostReading } from "./block-boundaries";

const ASCII_WHITESPACE_RUN = /[\t\n\f\r ]+/g;

const BLANK = /^\s*$/u;

const WRAPPER_TAGS = new Set(["span", "font"]);

const HELD_ATTRIBUTE = /^(?:style|hidden|role|lang|dir|aria-.+)$/;

interface Wrapper {
  element: Element;
  bare: boolean;
  texts: Text[];
}

const collapseWhitespace = (text: string): string => text.replace(ASCII_WHITESPACE_RUN, " ");

const showsOtherContent = (el: Element): boolean => showsAnotherTree(el) && !readsInPlace(el);

const isAtom = (el: Element): boolean => isKept(el) || showsOtherContent(el);

function isBlankElement(el: Element): boolean {
  return [...el.childNodes].every((child) => {
    if (child instanceof Text) return BLANK.test(child.data);

    return !(child instanceof Element) || (!isAtom(child) && isBlankElement(child));
  });
}

function innermost(el: Element): Element {
  const [only, ...others] = el.childNodes;

  if (others.length > 0 || !(only instanceof Element) || isAtom(only) || isBlankElement(only))
    return el;

  if (openRootOf(only)) return el;

  return innermost(only);
}

function chainOf(outer: Element, inner: Element): Element[] {
  const chain: Element[] = [];

  for (let el: Element | null = inner; el && el !== outer; el = el.parentElement) chain.push(el);

  return [...chain, outer];
}

const isPlainWrapper = (el: Element): boolean =>
  WRAPPER_TAGS.has(el.localName) &&
  !el.getAttributeNames().some((name) => HELD_ATTRIBUTE.test(name));

export function textsUnder(node: Node): Text[] {
  if (node instanceof Text) return [node];

  return [...node.childNodes].flatMap(textsUnder);
}

export class RunBuilder {
  readonly atoms = new Map<number, Node>();
  readonly groups = new Map<number, Element>();
  readonly carriers = new Map<Node, Node>();
  readonly inert = new Set<Text>();
  readonly textNodes: Text[] = [];
  readonly boundaries: Element[] = [];
  private readonly wrappers = new Map<number, Wrapper>();
  private nextKey = 0;

  nodesOf(children: Iterable<Node>): InlineNode[] {
    const nodes = [...children].flatMap((child) => this.nodeOf(child));

    const out: InlineNode[] = [];

    nodes.forEach((node, index) => {
      out.push(...this.unwrapped(node, out.at(-1), nodes[index + 1]));
    });

    return out;
  }

  private nodeOf(node: Node): InlineNode[] {
    if (node instanceof Text) {
      this.textNodes.push(node);

      return [{ kind: "text", text: collapseWhitespace(node.nodeValue ?? "") }];
    }

    if (!(node instanceof Element)) return [];

    if (showsAnotherTree(node) && !isKept(node) && !hostReading(node)) this.boundaries.push(node);

    this.nextKey += 1;
    const key = this.nextKey;

    if (isAtom(node)) {
      this.atoms.set(key, node);

      return [{ kind: "atom", key }];
    }

    if (isBlankElement(node)) return this.blank(node);

    const inner = innermost(node);
    const start = this.textNodes.length;
    this.groups.set(key, inner);

    if (inner !== node) this.carriers.set(inner, node);

    const children = this.nodesOf(inner.childNodes);
    const texts = this.textNodes.slice(start);

    if (this.isWrapper(node, inner, children, texts)) {
      const bare = chainOf(node, inner).every((el) => el.attributes.length === 0);
      this.wrappers.set(key, { element: node, bare, texts });
    }

    return [{ kind: "group", key, children }];
  }

  private blank(el: Element): InlineNode[] {
    const texts = textsUnder(el);

    for (const text of texts) {
      this.textNodes.push(text);
      this.inert.add(text);
    }

    return texts.map((text) => ({ kind: "text", text: collapseWhitespace(text.data) }));
  }

  private isWrapper(
    outer: Element,
    inner: Element,
    children: InlineNode[],
    texts: Text[],
  ): boolean {
    if (!chainOf(outer, inner).every(isPlainWrapper)) return false;

    if (!children.every((child) => child.kind === "text")) return false;

    return texts.filter((text) => !this.inert.has(text)).length === 1;
  }

  private unwrapped(
    node: InlineNode,
    previous: InlineNode | undefined,
    next: InlineNode | undefined,
  ): InlineNode[] {
    const wrapper = node.kind === "group" ? this.wrappers.get(node.key) : undefined;

    if (node.kind !== "group" || wrapper === undefined) return [node];

    if (!wrapper.bare && (previous?.kind === "text" || next?.kind === "text")) return [node];

    const inner = this.groups.get(node.key);

    if (inner) this.carriers.delete(inner);

    this.groups.delete(node.key);

    for (const text of wrapper.texts) this.carriers.set(text, wrapper.element);

    return node.children;
  }
}
