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
import { hasLetters } from "@lambe/translation/domain/text/letters";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { PageSurface, SurfaceListener } from "../../../application/ports/page-surface";
import type { SurfaceView } from "../../../domain/translation/surface-view";
import { readPageBrief } from "../brief/page-brief-reader";
import { readSurroundings } from "../brief/surroundings-reader";
import { LabelWatcher } from "../page-labels/label-watcher";
import { type PageLabel, PageLabels } from "../page-labels/page-labels";
import { PageRoles } from "../page-text/page-roles";
import {
  keepSiteTexts,
  type Patch,
  restore,
  siteText,
  slotLayout,
  translate,
} from "../painting/block-patch";
import { HeldHeights } from "../painting/held-heights";
import { isLoneNumber, sentText } from "../painting/lone-number";
import { OriginalCopies, type ShownTranslation } from "../painting/original-copies";
import { COPY_TAG } from "../painting/original-copy";
import { type Layout, snapshot } from "../painting/page-layout";
import { StructuredLayout } from "../painting/structured-layout";
import { BlockReader } from "../reading/block-reader";
import type { ReadBlock } from "../reading/read-block";
import { boxParent, deepElementAt, flatClosest, flatParent } from "../tree/flat-tree";
import { BlockWatcher, type Followed } from "../watching/block-watcher";
import { browserWatcherPorts, type WatcherPorts } from "../watching/watcher-ports";
import { boxOf, holds, type PagePoint } from "./passage-box";

export interface DomPageSurfaceDeps {
  doc: Document;
  window: Window;
  ids: () => BlockId;
  observers?: WatcherPorts;
}

const ANNOUNCED = [
  "[aria-live]:not([aria-live=off])",
  "[role=alert]",
  "[role=log]",
  "[role=status]",
  "output",
].join(", ");

const followedLabel = ({ block, element, place }: PageLabel): Followed =>
  place === "title"
    ? { id: block.id, target: element.ownerDocument.documentElement, alwaysVisible: true }
    : { id: block.id, target: element };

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
