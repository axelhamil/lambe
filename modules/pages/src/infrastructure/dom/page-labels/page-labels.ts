import { Result } from "@lambe/kernel/result";
import type { Block } from "@lambe/translation/domain/text/block";
import type { BlockTranslation } from "@lambe/translation/domain/text/block-translation";
import { cleanText } from "@lambe/translation/domain/text/clean-text";
import { hasLetters } from "@lambe/translation/domain/text/letters";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { SurfaceView } from "../../../domain/translation/surface-view";
import { declaredLanguageAt } from "../brief/declared-language";
import type { PageRoles } from "../page-text/page-roles";
import { isProtectedField } from "../tree/protected-nodes";
import {
  LABEL_SELECTOR,
  type LabelPlace,
  nodesOf,
  placeOf,
  readPlace,
  titleOf,
  translatedText,
  writePlace,
} from "./label-element";

export interface PageLabel {
  block: Block;
  element: Element;
  place: LabelPlace;
  source: string;
  shown: string;
  translated?: string;
}

interface PutBack {
  source: string;
  times: number;
}

interface PageLabelsDeps {
  doc: Document;
  ids: () => BlockId;
  roles: PageRoles;
}

const MOST_PUT_BACKS = 3;

export class PageLabels {
  private readonly labels = new Map<string, PageLabel>();
  private readonly owners = new WeakMap<Element, PageLabel>();
  private readonly putBacks = new WeakMap<Element, PutBack>();

  public constructor(private readonly deps: PageLabelsDeps) {}

  public scan(): PageLabel[] {
    return this.read(this.unreadUnder(this.deps.doc));
  }

  public all(): PageLabel[] {
    return [...this.labels.values()];
  }

  public labelOf(element: Element): PageLabel | undefined {
    return this.owners.get(element);
  }

  public unreadUnder(root: ParentNode): Element[] {
    const found = [...root.querySelectorAll(LABEL_SELECTOR)];

    if (root instanceof Element && root.matches(LABEL_SELECTOR)) found.unshift(root);

    return found.filter((element) => !this.owners.has(element));
  }

  public read(elements: Element[]): PageLabel[] {
    return elements.flatMap((element) => this.readOne(element) ?? []);
  }

  public siteTitle(): string {
    const title = titleOf(this.deps.doc);
    const label = title && this.owners.get(title);

    return cleanText(label && this.isUntouched(label) ? label.source : this.deps.doc.title);
  }

  public holds(id: BlockId): boolean {
    return this.labels.has(id.value);
  }

  public isUntouched({ element, place, shown }: PageLabel): boolean {
    return placeOf(element) === place && readPlace(element, place) === shown;
  }

  public giveBackIfSent(element: Element): void {
    const label = this.owners.get(element);

    if (!label || placeOf(element) === label.place) return;

    if (readPlace(element, label.place) === label.shown)
      writePlace(element, label.place, label.source);
  }

  public commit(translation: BlockTranslation): Result<void, { code: "BLOCK_DETACHED" }> {
    const label = this.labels.get(translation.blockId.value);

    if (!label?.element.isConnected || !this.isUntouched(label))
      return Result.fail({ code: "BLOCK_DETACHED" });

    const text = translatedText(label.block.nodes, translation);

    if (text === "") return Result.ok();

    label.translated = text;
    this.write(label, text);

    return Result.ok();
  }

  public revert(id: BlockId): void {
    const label = this.labels.get(id.value);

    if (!label) return;

    this.write(label, label.source);
    label.translated = undefined;
  }

  public show(view: SurfaceView): void {
    for (const label of this.labels.values())
      this.write(label, view === "original" ? label.source : (label.translated ?? label.source));
  }

  public release(label: PageLabel): void {
    const { block, element, place, source, shown } = label;
    const current = readPlace(element, place);

    this.labels.delete(block.id.value);
    this.owners.delete(element);

    if (current === shown) writePlace(element, place, source);
    else if (current === source) this.countPutBack(element, source);
  }

  private countPutBack(element: Element, source: string): void {
    const known = this.putBacks.get(element);
    const times = known?.source === source ? known.times + 1 : 1;

    this.putBacks.set(element, { source, times });
  }

  private isHeldBySite(element: Element, source: string): boolean {
    const known = this.putBacks.get(element);

    return known?.source === source && known.times >= MOST_PUT_BACKS;
  }

  private write(label: PageLabel, text: string): void {
    if (label.shown === text || !this.isUntouched(label)) return;

    label.shown = text;
    writePlace(label.element, label.place, text);
  }

  private readOne(element: Element): PageLabel | undefined {
    const place = placeOf(element);

    if (!place || !element.isConnected || isProtectedField(element)) return undefined;

    const source = readPlace(element, place);

    if (source === undefined || !hasLetters(source) || this.isHeldBySite(element, source))
      return undefined;

    const label: PageLabel = {
      block: {
        id: this.deps.ids(),
        nodes: nodesOf(element, source),
        role: this.deps.roles.isLeftOut(element) ? "never" : "menu",
        language: declaredLanguageAt(element),
      },
      element,
      place,
      source,
      shown: source,
    };

    this.labels.set(label.block.id.value, label);
    this.owners.set(element, label);

    return label;
  }
}
