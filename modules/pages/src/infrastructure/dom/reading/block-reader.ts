import { letterCount } from "@lambe/translation/domain/text/block-translation";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import { hasLetters } from "@lambe/translation/domain/text/letters";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { declaredLanguageOf } from "../brief/declared-language";
import { PageRoles } from "../page-text/page-roles";
import { COPY_TAG } from "../painting/original-copy";
import { flatChildren, flatClosest, flatParent, openRootOf } from "../tree/flat-tree";
import { HARD_EXCLUDED_SELECTOR, isExcluded, isInsideExcluded } from "../tree/protected-nodes";
import { hostReading, isBlockLike, SKIPPED_CONTAINERS, SKIPPED_SELECTOR } from "./block-boundaries";
import { type CommentAffix, codeCommentsIn, commentAffix } from "./code-comment";
import { RunBuilder } from "./inline-run";
import type { ReadBlock } from "./read-block";

export type ReadStep =
  | { kind: "block"; read: ReadBlock }
  | { kind: "changed"; ids: BlockId[]; container: Element }
  | { kind: "nothing" };

const NOTHING: ReadStep = { kind: "nothing" };

const LIVE_DATE_SELECTOR = "relative-time";

const ASCII_BLANK = /^[\t\n\f\r ]*$/;

const isBlank = (node: Node): boolean =>
  node instanceof Text && ASCII_BLANK.test(node.nodeValue ?? "");

function trimBlankEdges(run: Node[]): Node[] {
  const start = run.findIndex((node) => !isBlank(node));

  if (start === -1) return [];

  const end = run.findLastIndex((node) => !isBlank(node));

  return run.slice(start, end + 1);
}

const holdsLiveDate = (node: Node): boolean =>
  node instanceof Element &&
  (node.matches(LIVE_DATE_SELECTOR) || node.querySelector(LIVE_DATE_SELECTOR) !== null);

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
    for (const comment of codeCommentsIn(within)) yield this.readComment(comment);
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
