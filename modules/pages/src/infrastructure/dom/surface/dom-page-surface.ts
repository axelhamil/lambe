import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { PageBrief } from "@lambe/translation/domain/contract/content-brief";
import {
  NO_SURROUNDINGS,
  type Surroundings,
} from "@lambe/translation/domain/contract/surroundings";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { Block } from "@lambe/translation/domain/text/block";
import { type BlockTranslation, textSlots } from "@lambe/translation/domain/text/block-translation";
import { cleanText } from "@lambe/translation/domain/text/clean-text";
import type { InlineNode } from "@lambe/translation/domain/text/inline-node";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { PageSurface, SurfaceListener } from "../../../application/ports/page-surface";
import { reflowLines } from "../../../domain/comment/comment-reflow";
import type { SurfaceView } from "../../../domain/translation/surface-view";
import { readPageBrief } from "../brief/page-brief-reader";
import { readSurroundings } from "../brief/surroundings-reader";
import { LabelWatcher } from "../page-labels/label-watcher";
import { type PageLabel, PageLabels } from "../page-labels/page-labels";
import { PageRoles } from "../page-text/page-roles";
import { HeldHeights } from "../painting/held-heights";
import { OriginalCopies, type ShownTranslation } from "../painting/original-copies";
import { COPY_TAG } from "../painting/original-copy";
import type { Arrangement, Layout } from "../painting/page-layout";
import {
  BlockReader,
  type CommentAffix,
  hasLetters,
  type ReadBlock,
} from "../reading/block-reader";
import { boxParent, deepElementAt, flatClosest, flatParent } from "../tree/flat-tree";
import {
  BlockWatcher,
  browserWatcherPorts,
  type Followed,
  type WatcherPorts,
} from "../watching/block-watcher";

export interface DomPageSurfaceDeps {
  doc: Document;
  window: Window;
  ids: () => BlockId;
  observers?: WatcherPorts;
}

export interface PagePoint {
  x: number;
  y: number;
}

interface Patch {
  original: Layout;
  translated: Layout;
  extras: Text[];
  parked: WeakSet<Node>;
  shown: SurfaceView;
}

const ANNOUNCED = [
  "[aria-live]:not([aria-live=off])",
  "[role=alert]",
  "[role=log]",
  "[role=status]",
  "output",
].join(", ");

const NO_EXTRAS: ReadonlySet<Node> = new Set();

function rangeOf(scope: Node[]): Node[] {
  const [first] = scope;
  const last = scope.at(-1);
  const nodes: Node[] = [];

  for (let node: Node | null = first ?? null; node; node = node.nextSibling) {
    nodes.push(node);

    if (node === last) return nodes;
  }

  return [...(first?.parentNode?.childNodes ?? [])].filter((node) => scope.includes(node));
}

function snapshot(read: ReadBlock): Layout {
  const data = new Map(read.textNodes.map((text): [Text, string] => [text, text.data]));

  if (read.commentAffixes.size > 0) return { arrangements: [], data, dropped: [] };

  const nodes = rangeOf(read.scope);
  const parent = nodes[0]?.parentNode;
  const groups = [...read.groups.values()].map(
    (group): Arrangement => ({
      parent: group,
      nodes: [...group.childNodes],
      extras: NO_EXTRAS,
    }),
  );

  if (!parent) return { arrangements: groups, data, dropped: [] };

  return { arrangements: [{ parent, nodes, extras: NO_EXTRAS }, ...groups], data, dropped: [] };
}

function commentText(affix: CommentAffix, translation: string): string {
  const lines = reflowLines(translation, affix.lineLengths);
  const body = lines
    .map((line, index) => (index === 0 ? line : `${affix.separators[index - 1] ?? ""}${line}`))
    .join("");

  return `${affix.prefix}${body}${affix.suffix}`;
}

function slotLayout(read: ReadBlock, texts: string[]): Layout {
  const data = new Map<Text, string>();

  read.textNodes.forEach((node, index) => {
    const text = texts[index];

    if (text === undefined) return;

    const affix = read.commentAffixes.get(node);
    data.set(node, affix ? commentText(affix, text) : text);
  });

  return { arrangements: [], data, dropped: [] };
}

function keptInPlace(original: Node[], placed: Node[], rest: Node[]): Node[] {
  return rest.reduce((nodes, node) => {
    const before = original
      .slice(0, original.indexOf(node))
      .findLast((candidate) => nodes.includes(candidate));
    const at = before === undefined ? 0 : nodes.indexOf(before) + 1;

    return [...nodes.slice(0, at), node, ...nodes.slice(at)];
  }, placed);
}

class StructuredLayout {
  private readonly arrangements: Arrangement[] = [];
  private readonly data = new Map<Text, string>();
  private readonly visited = new Set<Node>();
  private readonly dropped: Node[] = [];
  private readonly carried = new Map<Node, Text>();
  readonly extras: Text[] = [];

  public constructor(
    private readonly doc: Document,
    private readonly read: ReadBlock,
    private readonly original: Layout,
    private readonly parked: WeakSet<Node>,
  ) {
    for (const [node, carrier] of read.carriers) {
      if (node instanceof Text && !read.inert.has(node)) this.carried.set(carrier, node);
    }
  }

  public build(nodes: InlineNode[]): Layout {
    const scope = this.original.arrangements[0];

    for (const text of this.read.inert) this.data.set(text, "");

    if (scope) this.arrange(scope, nodes);

    return { arrangements: this.arrangements, data: this.data, dropped: this.dropped };
  }

  private arrange(container: Arrangement, children: InlineNode[]): void {
    const own = new Set(container.nodes);
    const pool = container.nodes.flatMap((node) => this.poolOf(node));
    const extras = new Set<Node>();
    const placed: Node[] = [];

    for (const child of children) {
      if (child.kind === "text") {
        const text = pool.shift() ?? this.extra(extras);
        this.data.set(text, child.text);
        placed.push(this.anchorOf(text));
        continue;
      }

      const node =
        child.kind === "atom" ? this.read.atoms.get(child.key) : this.read.groups.get(child.key);

      if (!node || this.visited.has(node)) continue;

      this.visited.add(node);

      if (own.has(this.anchorOf(node))) placed.push(this.anchorOf(node));

      if (child.kind === "group") this.arrangeGroup(node, child.children);
    }

    for (const text of pool) this.data.set(text, "");

    const placedSet = new Set(placed);
    const groups = new Set([...this.read.groups.values()].map((group) => this.anchorOf(group)));
    const unplaced = container.nodes.filter((node) => !placedSet.has(node));
    const dropped = unplaced.filter((node) => groups.has(node));
    const anchor = dropped.length === own.size ? dropped.shift() : undefined;
    const rest = unplaced.filter((node) => !groups.has(node) || node === anchor);

    if (anchor) this.empty(anchor);

    this.dropped.push(...dropped);

    this.arrangements.push({
      ...container,
      nodes: keptInPlace(container.nodes, placed, rest),
      extras,
    });
  }

  private empty(group: Node): void {
    for (const text of this.read.textNodes) if (group.contains(text)) this.data.set(text, "");
  }

  private poolOf(node: Node): Text[] {
    if (node instanceof Text) return this.read.inert.has(node) ? [] : [node];

    const carried = this.carried.get(node);

    return carried ? [carried] : [];
  }

  private anchorOf(node: Node): Node {
    return this.read.carriers.get(node) ?? node;
  }

  private arrangeGroup(group: Node, children: InlineNode[]): void {
    const container = this.original.arrangements.find(
      (arrangement) => arrangement.parent === group,
    );

    if (container) this.arrange(container, children);
  }

  private extra(extras: Set<Node>): Text {
    const text = this.doc.createTextNode("");
    this.extras.push(text);
    this.parked.add(text);
    extras.add(text);

    return text;
  }
}

function referenceAfter(arrangement: Arrangement): Node | null | undefined {
  const { parent, nodes, extras } = arrangement;
  const members = new Set(nodes);
  const attached = nodes.filter((node) => node.parentNode === parent);

  if (!attached.some((node) => !extras.has(node))) return undefined;

  const last = [...parent.childNodes].findLast((child) => members.has(child));

  return last?.nextSibling ?? null;
}

function place(arrangement: Arrangement, parked: WeakSet<Node>): void {
  const { parent, nodes } = arrangement;
  let ref = referenceAfter(arrangement);

  if (ref === undefined) return;

  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = nodes[index];

    if (!node) continue;

    const reinsert = node.parentNode === null && parked.has(node);

    if (node.parentNode !== parent && !reinsert) continue;

    if (reinsert || node.nextSibling !== ref) parent.insertBefore(node, ref);

    parked.delete(node);
    ref = node;
  }
}

function apply(layout: Layout, parked: WeakSet<Node>): void {
  for (const [text, value] of layout.data) {
    if (text.data !== value) text.data = value;
  }

  for (const node of layout.dropped) {
    if (!node.parentNode) continue;

    node.parentNode.removeChild(node);
    parked.add(node);
  }

  for (const arrangement of layout.arrangements) place(arrangement, parked);
}

function restore(patch: Patch): void {
  patch.shown = "original";

  for (const extra of patch.extras) {
    if (!extra.parentNode) continue;

    extra.parentNode.removeChild(extra);
    patch.parked.add(extra);
  }

  apply(patch.original, patch.parked);
}

function translate(patch: Patch): void {
  patch.shown = "translated";
  apply(patch.translated, patch.parked);
}

function siteText({ original, translated, shown }: Patch, text: Text): string {
  const source = original.data.get(text) ?? "";
  const written = shown === "translated" ? (translated.data.get(text) ?? source) : source;

  return text.data === written ? source : text.data;
}

function keepSiteTexts(patch: Patch): void {
  for (const text of [...patch.original.data.keys()]) {
    patch.original.data.set(text, siteText(patch, text));
  }
}

function sentText(read: ReadBlock, text: Text): string {
  return textSlots(read.block.nodes)[read.textNodes.indexOf(text)] ?? "";
}

function isLoneNumber(read: ReadBlock, text: Text): boolean {
  const { parentNode: parent } = text;

  if (parent?.childNodes.length !== 1 || hasLetters(sentText(read, text))) return false;

  return [...read.groups.values()].some((group) => group === parent);
}

function boxOf(read: ReadBlock, copy: Element | undefined): DOMRect | undefined {
  const parent = read.scope.find((node) => node.isConnected)?.parentNode;
  const nodes = [...(parent?.childNodes ?? [])].filter((node) => read.scope.includes(node));
  const [first] = nodes;
  const last = nodes.at(-1);

  if (!first || !last) return undefined;

  const range = first.ownerDocument?.createRange();

  range?.setStartBefore(copy ?? first);
  range?.setEndAfter(last);

  return range?.getBoundingClientRect();
}

const followedLabel = ({ block, element, place }: PageLabel): Followed =>
  place === "title"
    ? { id: block.id, target: element.ownerDocument.documentElement, alwaysVisible: true }
    : { id: block.id, target: element };

function holds(box: DOMRect | undefined, { x, y }: PagePoint): boolean {
  if (!box) return false;

  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

export class DomPageSurface implements PageSurface {
  private readonly reader: BlockReader;
  private readonly labels: PageLabels;
  private readonly reads = new Map<string, ReadBlock>();
  private readonly originals = new Map<string, Layout>();
  private readonly patches = new Map<string, Patch>();
  private readonly originalData = new WeakMap<Node, string>();
  private readonly addedTexts = new WeakSet<Node>();
  private readonly drafts = new Map<string, BlockTranslation>();
  private readonly heights: HeldHeights;
  private readonly copies: OriginalCopies;
  private readonly ports: WatcherPorts;
  private watcher: BlockWatcher | undefined;

  public constructor(private readonly deps: DomPageSurfaceDeps) {
    this.ports = deps.observers ?? browserWatcherPorts(deps.window);
    this.heights = new HeldHeights(deps.window);
    this.copies = new OriginalCopies({
      window: deps.window,
      nextFrame: (callback) => this.ports.nextFrame(callback),
      shown: (key) => this.shownTranslation(key),
      mutate: (change) => this.mutate(change),
    });

    const roles = new PageRoles(deps.doc);

    this.reader = new BlockReader(deps.doc, deps.ids, roles);
    this.labels = new PageLabels({ doc: deps.doc, ids: deps.ids, roles });
  }

  public readBrief(): PageBrief {
    const brief = readPageBrief(this.deps.doc, (element) => this.originalText(element));

    return { ...brief, title: this.labels.siteTitle() };
  }

  public siteTextOf(node: Node): string {
    if (this.addedTexts.has(node) || node.parentElement?.closest(COPY_TAG)) return "";

    return this.originalData.get(node) ?? node.nodeValue ?? "";
  }

  public readSurroundings(id: BlockId): Surroundings {
    const read = this.reads.get(id.value);

    return read ? readSurroundings(read, this.reads.values()) : NO_SURROUNDINGS;
  }

  public scan(): Block[] {
    const reads = this.reader.read(this.deps.doc);

    this.remember(reads);

    return [...reads, ...this.labels.scan()].map(({ block }) => block);
  }

  public watch(listener: SurfaceListener): () => void {
    this.watcher?.stop();

    const labels = new LabelWatcher({
      labels: this.labels,
      ports: this.ports,
      onFound: (found) => {
        listener.onBlocks(found.map(({ block }) => block));
        watcher.follow(found.map(followedLabel));
      },
      onLost: (lost) => watcher.forget(lost.map(({ block }) => block.id)),
    });
    const watcher = new BlockWatcher({
      root: this.deps.doc,
      reader: this.reader,
      ports: this.ports,
      listener,
      onRead: (reads) => this.remember(reads),
      onDetached: (ids) => this.drop(ids),
      isRewritten: (id, text) => this.isRewritten(id.value, text),
      isAttached: (read) => this.isAttached(read),
      onRecords: (records) => labels.note(records),
      onOpened: (root) => labels.look(root),
    });

    this.watcher = watcher;
    watcher.start([...this.reads.values()]);
    watcher.follow(this.labels.all().map(followedLabel));

    return () => {
      labels.stop();
      watcher.stop();

      if (this.watcher === watcher) this.watcher = undefined;
    };
  }

  public commit(translation: BlockTranslation): Result<void, { code: "BLOCK_DETACHED" }> {
    const written = this.write(translation);

    this.heights.release(translation.blockId.value);

    return written;
  }

  private write(translation: BlockTranslation): Result<void, { code: "BLOCK_DETACHED" }> {
    this.watcher?.catchUp();

    if (this.labels.holds(translation.blockId))
      return this.mutate(() => this.labels.commit(translation));

    const key = translation.blockId.value;
    const read = this.reads.get(key);

    this.drafts.delete(key);

    if (!read || !this.isAttached(read)) {
      this.mutate(() => this.forget(key));

      return Result.fail({ code: "BLOCK_DETACHED" });
    }

    this.mutate(() => this.patch(key, read, translation));
    this.copies.add([key]);

    return Result.ok();
  }

  public draft(translation: BlockTranslation): void {
    const key = translation.blockId.value;

    if (!this.takesDrafts(key)) return;

    const isFirst = this.drafts.size === 0;

    this.drafts.set(key, translation);

    if (isFirst) this.ports.nextFrame(() => this.showDrafts());
  }

  public revert(id: BlockId): void {
    this.watcher?.catchUp();
    this.drafts.delete(id.value);
    this.heights.release(id.value);

    if (this.labels.holds(id)) this.mutate(() => this.labels.revert(id));

    const patch = this.patches.get(id.value);

    if (patch === undefined) return;

    this.patches.delete(id.value);
    this.mutate(() => this.giveBack(id.value, patch));
  }

  public show(view: SurfaceView): void {
    this.watcher?.catchUp();
    this.drafts.clear();
    this.heights.releaseAll();
    this.mutate(() => {
      if (view === "original") this.copies.clear();

      for (const patch of this.patches.values()) {
        if (view === "original") restore(patch);
        else translate(patch);
      }

      this.labels.show(view);
    });
    this.copyShown();
  }

  public pair(translation: Option<LanguageCode>): void {
    this.watcher?.catchUp();
    this.copies.speak(translation);

    if (translation.isNone()) this.mutate(() => this.copies.clear());
    else this.copyShown();
  }

  public showPassage(id: BlockId, view: SurfaceView): void {
    this.watcher?.catchUp();

    const patch = this.patches.get(id.value);

    if (!patch) return;

    this.mutate(() => (view === "original" ? this.giveBack(id.value, patch) : translate(patch)));

    if (view === "translated") this.copies.add([id.value]);
  }

  public passageAt(point: PagePoint): Option<BlockId> {
    const hit = deepElementAt(this.deps.doc, point.x, point.y);

    if (!hit) return Option.none();

    const around = this.ancestorsInBlock(hit);
    const found = [...this.reads.values()]
      .filter(
        ({ scope }) =>
          (scope[0] && around.has(boxParent(scope[0]))) || scope.some((node) => node.contains(hit)),
      )
      .find((read) => holds(boxOf(read, this.copies.of(read.block.id.value)), point));

    return Option.fromNullable(found?.block.id);
  }

  public boxOf(id: BlockId): Option<DOMRect> {
    const read = this.reads.get(id.value);

    return Option.fromNullable(read && boxOf(read, this.copies.of(id.value)));
  }

  private giveBack(key: string, patch: Patch): void {
    this.copies.remove(key);
    restore(patch);
  }

  private copyShown(): void {
    const keys = [...this.patches].flatMap(([key, { shown }]) =>
      shown === "translated" ? [key] : [],
    );
    const isOnScreen = (key: string): boolean => this.watcher?.isOnScreen(key) ?? false;

    this.copies.add([...keys.filter(isOnScreen), ...keys.filter((key) => !isOnScreen(key))]);
  }

  private shownTranslation(key: string): ShownTranslation | undefined {
    const read = this.reads.get(key);
    const patch = this.patches.get(key);

    return read && patch?.shown === "translated" ? { ...patch, read } : undefined;
  }

  private ancestorsInBlock(hit: Element): ReadonlySet<Element | null> {
    const container = this.reader.containerOf(hit);
    const around = new Set([container]);

    for (let el: Element | null = hit; el && el !== container; el = flatParent(el)) around.add(el);

    return around;
  }

  private takesDrafts(key: string): boolean {
    const parent = this.containerOf(key);

    if (!parent || flatClosest(parent, ANNOUNCED)) return false;

    return !this.deps.window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  private containerOf(key: string): Element | null | undefined {
    const first = this.reads.get(key)?.scope[0];

    return first && boxParent(first);
  }

  private showDrafts(): void {
    for (const key of this.drafts.keys()) this.heights.hold(key, this.containerOf(key));

    for (const translation of [...this.drafts.values()]) {
      if (this.drafts.has(translation.blockId.value)) this.write(translation);
    }
  }

  private patch(key: string, read: ReadBlock, translation: BlockTranslation): void {
    const previous = this.patches.get(key);

    if (previous) restore(previous);

    const original = this.originals.get(key) ?? snapshot(read);
    this.originals.set(key, original);

    for (const [text, value] of original.data) this.originalData.set(text, value);

    const patch = this.layout(read, translation, original);
    this.keepNumbers(read, patch);
    this.patches.set(key, patch);

    this.reader.claim(patch.extras, read.block.id);

    for (const extra of patch.extras) this.addedTexts.add(extra);

    translate(patch);
  }

  private isAttached({ block, scope }: ReadBlock): boolean {
    const [first] = scope;

    if (first === undefined || first.isConnected) return first !== undefined;

    const patch = this.patches.get(block.id.value);

    if (!patch?.parked.has(first)) return false;

    return patch.original.arrangements[0]?.parent.isConnected ?? false;
  }

  private isRewritten(key: string, text: Text): boolean {
    const read = this.reads.get(key);
    const patch = this.patches.get(key);

    if (!read) return false;

    const current = patch ? siteText(patch, text) : text.data;
    const known = patch ? (patch.original.data.get(text) ?? "") : sentText(read, text);

    if (cleanText(current) === cleanText(known)) return false;

    if (hasLetters(current) || !isLoneNumber(read, text)) return true;

    this.originals.get(key)?.data.set(text, current);
    patch?.translated.data.set(text, current);

    return false;
  }

  private layout(read: ReadBlock, translation: BlockTranslation, original: Layout): Patch {
    const parked = new WeakSet<Node>();
    const shown = "original";

    if (translation.kind === "text-slots") {
      const translated = slotLayout(read, translation.texts);

      return { original, translated, extras: [], parked, shown };
    }

    if (read.commentAffixes.size > 0) {
      const translated = slotLayout(read, textSlots(translation.nodes));

      return { original, translated, extras: [], parked, shown };
    }

    const builder = new StructuredLayout(this.deps.doc, read, original, parked);
    const translated = builder.build(translation.nodes);

    return { original, translated, extras: builder.extras, parked, shown };
  }

  private keepNumbers(read: ReadBlock, { original, translated }: Patch): void {
    for (const text of read.textNodes) {
      const current = original.data.get(text) ?? "";

      if (hasLetters(current) || !isLoneNumber(read, text)) continue;

      if (cleanText(current) !== cleanText(sentText(read, text)))
        translated.data.set(text, current);
    }
  }

  private originalText(element: Element): string {
    const walker = this.deps.doc.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let text = "";

    for (let node = walker.nextNode(); node !== null; node = walker.nextNode())
      text += this.siteTextOf(node);

    return text;
  }

  private remember(reads: ReadBlock[]): void {
    for (const read of reads) this.reads.set(read.block.id.value, read);
  }

  private drop(ids: BlockId[]): void {
    this.mutate(() => {
      for (const id of ids) {
        const patch = this.patches.get(id.value);

        if (patch) {
          keepSiteTexts(patch);
          restore(patch);
        }

        this.forget(id.value);
      }
    });
  }

  private forget(key: string): void {
    this.reader.release(this.reads.get(key)?.textNodes ?? []);
    this.reader.release(this.patches.get(key)?.extras ?? []);

    for (const text of this.originals.get(key)?.data.keys() ?? []) this.originalData.delete(text);

    this.drafts.delete(key);
    this.heights.release(key);
    this.copies.remove(key);
    this.reads.delete(key);
    this.originals.delete(key);
    this.patches.delete(key);
  }

  private mutate<T>(change: () => T): T {
    return this.watcher ? this.watcher.suppress(change) : change();
  }
}
