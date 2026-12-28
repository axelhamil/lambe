import type { Block } from "@lambe/translation/domain/text/block";
import { letterCount } from "@lambe/translation/domain/text/block-translation";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { splitCommentMarker } from "../../../domain/comment/comment-marker";
import { declaredLanguageOf } from "../brief/declared-language";
import { PageRoles } from "../page-text/page-roles";
import { COPY_TAG } from "../painting/original-copy";
import { flatChildren, flatClosest, flatParent, openRootOf, slottedNodes } from "../tree/flat-tree";
import {
  HARD_EXCLUDED_SELECTOR,
  isExcluded,
  isInsideExcluded,
  isProtectedInline,
} from "../tree/protected-nodes";
import {
  hostReadingSlot,
  isBlockHost,
  isNamedSlotContent,
  readsInPlace,
  showsAnotherTree,
} from "../tree/shadow-content";

export interface CommentAffix {
  prefix: string;
  suffix: string;
  separators: string[];
  lineLengths: number[];
}

export interface ReadBlock {
  block: Block;
  scope: Node[];
  atoms: Map<number, Node>;
  groups: Map<number, Element>;
  carriers: Map<Node, Node>;
  inert: Set<Text>;
  textNodes: Text[];
  commentAffixes: Map<Text, CommentAffix>;
}

export type ReadStep =
  | { kind: "block"; read: ReadBlock }
  | { kind: "changed"; ids: BlockId[]; container: Element }
  | { kind: "nothing" };

const NOTHING: ReadStep = { kind: "nothing" };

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

const SKIPPED_CONTAINERS = new Set(["head", "template", "datalist", "option"]);

const SKIPPED_SELECTOR = [...SKIPPED_CONTAINERS].join(", ");

const CODE_CONTAINER_SELECTOR = "pre, code";

const COMMENT_SELECTOR =
  '.pl-c, .hljs-comment, .token.comment, .cm-comment, .tok-comment, [class~="comment"]';

const LIVE_DATE_SELECTOR = "relative-time";

const ASCII_WHITESPACE_RUN = /[\t\n\f\r ]+/g;

const ASCII_BLANK = /^[\t\n\f\r ]*$/;

const BLANK = /^\s*$/u;

const WRAPPER_TAGS = new Set(["span", "font"]);

const HELD_ATTRIBUTE = /^(?:style|hidden|role|lang|dir|aria-.+)$/;

const LETTER = /\p{L}/u;

export const hasLetters = (text: string): boolean => LETTER.test(text);

export const holdsBlocks = (el: Element): boolean =>
  BLOCK_TAG_SET.has(el.localName) || el.querySelector(BLOCK_SELECTOR) !== null;

export const isReadAlone = (el: Element): boolean => holdsBlocks(el) || isNamedSlotContent(el);

function startsBlock(el: Element): boolean {
  if (BLOCK_TAG_SET.has(el.localName) || SKIPPED_CONTAINERS.has(el.localName)) return true;

  if (isKept(el)) return false;

  if (slottedNodes(el).some((node) => node instanceof Element && startsBlock(node))) return true;

  return isBlockHost(el, BLOCK_SELECTOR) || el.querySelector(BLOCK_SELECTOR) !== null;
}

const isBlockLike = (el: Element): boolean =>
  startsBlock(el) || (isNamedSlotContent(el) && !isKept(el));

const collapseWhitespace = (text: string): string => text.replace(ASCII_WHITESPACE_RUN, " ");

const isBlank = (node: Node): boolean =>
  node instanceof Text && ASCII_BLANK.test(node.nodeValue ?? "");

function trimBlankEdges(run: Node[]): Node[] {
  const start = run.findIndex((node) => !isBlank(node));

  if (start === -1) return [];

  const end = run.findLastIndex((node) => !isBlank(node));

  return run.slice(start, end + 1);
}

function commentAffix(value: string): { body: string; affix: CommentAffix } | undefined {
  const lines = value.split("\n").map(splitCommentMarker);
  const kept = lines.flatMap((line, index) => (ASCII_BLANK.test(line.body) ? [] : [index]));
  const first = kept[0];
  const last = kept[kept.length - 1];

  if (first === undefined || last === undefined) return undefined;

  const raw = value.split("\n");
  const head = raw
    .slice(0, first)
    .map((line) => `${line}\n`)
    .join("");
  const tail = raw
    .slice(last + 1)
    .map((line) => `\n${line}`)
    .join("");
  const span = lines.slice(first, last + 1);

  const separators = span
    .slice(1)
    .map((line, index) => `${span[index]?.suffix ?? ""}\n${line.prefix}`);

  return {
    body: span
      .map((line) => line.body)
      .filter((body) => !ASCII_BLANK.test(body))
      .join(" "),
    affix: {
      prefix: `${head}${span[0]?.prefix ?? ""}`,
      suffix: `${span[span.length - 1]?.suffix ?? ""}${tail}`,
      separators,
      lineLengths: span.map((line) => (ASCII_BLANK.test(line.body) ? 0 : line.body.length)),
    },
  };
}

function isOutermostCodeComment(comment: Element): boolean {
  if (comment.matches(CODE_CONTAINER_SELECTOR) || flatClosest(comment, HARD_EXCLUDED_SELECTOR))
    return false;

  const container = comment.parentElement?.closest(CODE_CONTAINER_SELECTOR);

  if (!container) return false;

  const outer = comment.parentElement?.closest(COMMENT_SELECTOR);

  return !outer || outer === container || !container.contains(outer);
}

function hostReading(slot: Element): Element | null {
  const host = hostReadingSlot(slot);

  return host && !isBlockLike(host) ? host : null;
}

const showsOtherContent = (el: Element): boolean => showsAnotherTree(el) && !readsInPlace(el);

interface Wrapper {
  element: Element;
  bare: boolean;
  texts: Text[];
}

const isKept = (el: Element): boolean => isExcluded(el) || isProtectedInline(el);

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

const holdsLiveDate = (node: Node): boolean =>
  node instanceof Element &&
  (node.matches(LIVE_DATE_SELECTOR) || node.querySelector(LIVE_DATE_SELECTOR) !== null);

export function textsUnder(node: Node): Text[] {
  if (node instanceof Text) return [node];

  return [...node.childNodes].flatMap(textsUnder);
}

class RunBuilder {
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

export class BlockReader {
  private readonly owners = new WeakMap<Text, BlockId>();
  private readonly opened: ShadowRoot[] = [];

  public constructor(
    private readonly doc: Document,
    private readonly ids: () => BlockId,
    private readonly roles: PageRoles = new PageRoles(doc),
  ) {}

  public read(root: ParentNode): ReadBlock[] {
    return [...this.walk(root)].flatMap((step) => (step.kind === "block" ? [step.read] : []));
  }

  public *walk(root: ParentNode): Generator<ReadStep> {
    this.roles.learn(root);

    if (root instanceof Element && flatClosest(root, SKIPPED_SELECTOR)) return;

    if (root instanceof Element && isInsideExcluded(root)) {
      yield* this.readComments(root);

      return;
    }

    yield* this.visit(root, true);
  }

  public *walkOwnText(container: Element): Generator<ReadStep> {
    this.roles.learn(container);

    if (flatClosest(container, SKIPPED_SELECTOR)) return;

    if (isInsideExcluded(container)) {
      yield* this.readComments(container);

      return;
    }

    yield* this.visit(container, false);
  }

  public containerOf(node: Node): Element | null {
    let element = node instanceof Element ? node : flatParent(node);

    while (element && !isBlockLike(element)) element = hostReading(element) ?? flatParent(element);

    return element;
  }

  public ownerOf(text: Text): BlockId | undefined {
    return this.owners.get(text);
  }

  public claim(texts: Text[], id: BlockId): void {
    for (const text of texts) this.owners.set(text, id);
  }

  public release(texts: Iterable<Text>): void {
    for (const text of texts) this.owners.delete(text);
  }

  public takeOpened(): ShadowRoot[] {
    return this.opened.splice(0);
  }

  private *visit(container: ParentNode, deep: boolean): Generator<ReadStep> {
    if (container instanceof Element && container.matches(LIVE_DATE_SELECTOR)) return;

    const root = openRootOf(container);
    const children = flatChildren(container);
    let run: Node[] = [];

    if (root) this.opened.push(root);

    for (const child of children) {
      if (child instanceof Text) {
        run.push(child);
        continue;
      }

      if (!(child instanceof Element) || child.localName === COPY_TAG) continue;

      if (!isBlockLike(child)) {
        run.push(child);
        continue;
      }

      yield* this.readRun(run, deep);
      run = [];

      if (deep) yield* this.visitBlock(child);
    }

    yield* this.readRun(run, deep);
  }

  private *visitBlock(el: Element): Generator<ReadStep> {
    if (SKIPPED_CONTAINERS.has(el.localName)) return;

    if (el.matches(HARD_EXCLUDED_SELECTOR)) return;

    if (isExcluded(el)) {
      yield* this.readComments(el);

      return;
    }

    yield* this.visit(el, true);
  }

  private *readRun(run: Node[], deep: boolean): Generator<ReadStep> {
    const parent = run[0]?.parentNode;
    const scope = trimBlankEdges(run.filter((node) => node.parentNode === parent));
    const [first] = scope;

    if (!first?.isConnected) return;

    const builder = new RunBuilder();
    const nodes = builder.nodesOf(scope);

    yield this.blockOf(first, scope, nodes, builder);

    for (const boundary of builder.boundaries) yield* this.visit(boundary, deep);
  }

  private blockOf(first: Node, scope: Node[], nodes: InlineNode[], builder: RunBuilder): ReadStep {
    if (letterCount(nodes) === 0) return NOTHING;

    const container = () => this.containerOf(first);

    if (scope.some(holdsLiveDate)) return this.giveBack(container, builder.textNodes);

    return this.take(container, builder.textNodes, () => ({
      block: {
        id: this.ids(),
        nodes,
        role: this.roles.roleOf(builder.textNodes),
        language: declaredLanguageOf(builder.textNodes),
      },
      scope,
      atoms: builder.atoms,
      groups: builder.groups,
      carriers: builder.carriers,
      inert: builder.inert,
      textNodes: builder.textNodes,
      commentAffixes: new Map(),
    }));
  }

  private ownersOf(texts: Text[]): Map<string, BlockId> {
    return new Map(
      texts.flatMap((text) => {
        const owner = this.owners.get(text);

        return owner ? [[owner.value, owner]] : [];
      }),
    );
  }

  private giveBack(containerOf: () => Element | null, texts: Text[]): ReadStep {
    const owners = this.ownersOf(texts);

    return owners.size === 0 ? NOTHING : this.changed(owners, containerOf());
  }

  private changed(owners: Map<string, BlockId>, container: Element | null): ReadStep {
    return container ? { kind: "changed", ids: [...owners.values()], container } : NOTHING;
  }

  private take(containerOf: () => Element | null, texts: Text[], build: () => ReadBlock): ReadStep {
    const owners = this.ownersOf(texts);

    if (owners.size === 0) {
      const read = build();

      this.claim(texts, read.block.id);

      return { kind: "block", read };
    }

    const grew = texts.some((text) => !this.owners.has(text) && hasLetters(text.data));

    if (owners.size === 1 && !grew) return NOTHING;

    return this.changed(owners, containerOf());
  }

  private *readComments(within: Element): Generator<ReadStep> {
    const enclosing = within.closest(COMMENT_SELECTOR);
    const candidates = [
      ...(enclosing ? [enclosing] : []),
      ...within.querySelectorAll(COMMENT_SELECTOR),
    ];

    for (const comment of candidates) {
      if (isOutermostCodeComment(comment)) yield this.readComment(comment);
    }
  }

  private readComment(comment: Element): ReadStep {
    const walker = this.doc.createTreeWalker(comment, NodeFilter.SHOW_TEXT);
    const nodes: InlineNode[] = [];
    const textNodes: Text[] = [];
    const commentAffixes = new Map<Text, CommentAffix>();

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!(node instanceof Text)) continue;

      const split = commentAffix(node.nodeValue ?? "");

      if (!split) continue;

      nodes.push({ kind: "text", text: split.body });
      textNodes.push(node);
      commentAffixes.set(node, split.affix);
    }

    if (letterCount(nodes) === 0) return NOTHING;

    const role = this.roles.roleOf(textNodes);

    return this.take(
      () => comment,
      textNodes,
      () => ({
        block: {
          id: this.ids(),
          nodes,
          role: role === "main" ? "side" : role,
          language: declaredLanguageOf(textNodes),
        },
        scope: [comment],
        atoms: new Map(),
        groups: new Map(),
        carriers: new Map(),
        inert: new Set(),
        textNodes,
        commentAffixes,
      }),
    );
  }
}
