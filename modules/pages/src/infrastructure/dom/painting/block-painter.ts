import { type BlockTranslation, textSlots } from "@lambe/translation/domain/text/block-translation";
import { cleanText } from "@lambe/translation/domain/text/clean-text";
import { hasLetters } from "@lambe/translation/domain/text/letters";
import type { SurfaceView } from "../../../domain/translation/surface-view";
import type { BlockReader } from "../reading/block-reader";
import type { ReadBlock } from "../reading/read-block";
import { keepSiteTexts, type Patch, restore, siteText, slotLayout, translate } from "./block-patch";
import { isLoneNumber, sentText } from "./lone-number";
import { type Layout, snapshot } from "./page-layout";
import { StructuredLayout } from "./structured-layout";

function keepNumbers(read: ReadBlock, { original, translated }: Patch): void {
  for (const text of read.textNodes) {
    const current = original.data.get(text) ?? "";

    if (hasLetters(current) || !isLoneNumber(read, text)) continue;

    if (cleanText(current) !== cleanText(sentText(read, text))) translated.data.set(text, current);
  }
}

export class BlockPainter {
  private readonly originals = new Map<string, Layout>();
  private readonly patches = new Map<string, Patch>();
  private readonly originalData = new WeakMap<Node, string>();
  private readonly addedTexts = new WeakSet<Node>();

  public constructor(
    private readonly doc: Document,
    private readonly reader: BlockReader,
  ) {}

  public patchOf(key: string): Patch | undefined {
    return this.patches.get(key);
  }

  public translatedKeys(): string[] {
    return [...this.patches].flatMap(([key, { shown }]) => (shown === "translated" ? [key] : []));
  }

  public siteTextOf(node: Node): string {
    if (this.addedTexts.has(node)) return "";

    return this.originalData.get(node) ?? node.nodeValue ?? "";
  }

  public paint(read: ReadBlock, translation: BlockTranslation): void {
    const key = read.block.id.value;
    const previous = this.patches.get(key);

    if (previous) restore(previous);

    const original = this.originals.get(key) ?? snapshot(read);

    this.originals.set(key, original);

    for (const [text, value] of original.data) this.originalData.set(text, value);

    const patch = this.patchFor(read, translation, original);

    keepNumbers(read, patch);
    this.patches.set(key, patch);
    this.reader.claim(patch.extras, read.block.id);

    for (const extra of patch.extras) this.addedTexts.add(extra);

    translate(patch);
  }

  public showAll(view: SurfaceView): void {
    for (const patch of this.patches.values()) {
      if (view === "original") restore(patch);
      else translate(patch);
    }
  }

  public unpaint(key: string): void {
    const patch = this.patches.get(key);

    if (!patch) return;

    this.patches.delete(key);
    restore(patch);
  }

  public giveBackToSite(key: string): void {
    const patch = this.patches.get(key);

    if (!patch) return;

    keepSiteTexts(patch);
    restore(patch);
  }

  public forget(key: string): void {
    this.reader.release(this.patches.get(key)?.extras ?? []);

    for (const text of this.originals.get(key)?.data.keys() ?? []) this.originalData.delete(text);

    this.originals.delete(key);
    this.patches.delete(key);
  }

  public isAttached({ block, scope }: ReadBlock): boolean {
    const [first] = scope;

    if (first === undefined || first.isConnected) return first !== undefined;

    const patch = this.patches.get(block.id.value);

    if (!patch?.parked.has(first)) return false;

    return patch.original.arrangements[0]?.parent.isConnected ?? false;
  }

  public isRewritten(read: ReadBlock, text: Text): boolean {
    const key = read.block.id.value;
    const patch = this.patches.get(key);
    const current = patch ? siteText(patch, text) : text.data;
    const known = patch ? (patch.original.data.get(text) ?? "") : sentText(read, text);

    if (cleanText(current) === cleanText(known)) return false;

    if (hasLetters(current) || !isLoneNumber(read, text)) return true;

    this.originals.get(key)?.data.set(text, current);
    patch?.translated.data.set(text, current);

    return false;
  }

  private patchFor(read: ReadBlock, translation: BlockTranslation, original: Layout): Patch {
    const parked = new WeakSet<Node>();
    const shown = "original";

    if (translation.kind === "text-slots" || read.commentAffixes.size > 0) {
      const texts =
        translation.kind === "text-slots" ? translation.texts : textSlots(translation.nodes);

      return { original, translated: slotLayout(read, texts), extras: [], parked, shown };
    }

    const builder = new StructuredLayout(this.doc, read, original, parked);
    const translated = builder.build(translation.nodes);

    return { original, translated, extras: builder.extras, parked, shown };
  }
}
