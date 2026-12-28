import { hasLetters } from "@lambe/translation/domain/text/letters";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import { holdsBlocks, isReadAlone } from "../reading/block-boundaries";
import { textsUnder } from "../reading/inline-run";
import { flatParent, innerSlots, isInsideOneOf } from "../tree/flat-tree";
import { boundariesIn } from "../tree/shadow-content";

export interface TouchedPlace {
  node: Node;
  alreadyRead: boolean;
  roots: Element[];
}

interface PageChangesDeps {
  ownerOf(text: Text): BlockId | undefined;
  isRewritten(id: BlockId, text: Text): boolean;
}

function inlineTexts(node: Node): Text[] {
  return node instanceof Element && holdsBlocks(node) ? [] : textsUnder(node);
}

function replacedWhole(records: MutationRecord[]): Set<Node> {
  const added = new Set(records.flatMap(({ addedNodes }) => [...addedNodes]));
  const emptied = new Set(
    records.flatMap(({ target, removedNodes }) => (removedNodes.length > 0 ? [target] : [])),
  );

  return new Set(
    [...emptied].filter((node) => [...node.childNodes].every((child) => added.has(child))),
  );
}

export class PageChanges {
  private readonly addedRoots = new Set<Element>();
  private readonly touched = new Map<Node, TouchedPlace>();
  private readonly rewritten = new Map<string, BlockId>();
  private removals = false;

  public constructor(private readonly deps: PageChangesDeps) {}

  public note(records: MutationRecord[]): void {
    const replaced = replacedWhole(records);

    for (const record of records) {
      if (record.type === "characterData") this.noteText(record.target);
      else if (record.type === "childList") this.noteChildren(record, replaced.has(record.target));
    }
  }

  public isEmpty(): boolean {
    return this.addedRoots.size === 0 && this.touched.size === 0 && !this.removals;
  }

  public takeRewritten(): BlockId[] {
    const rewritten = [...this.rewritten.values()];

    this.rewritten.clear();

    return rewritten;
  }

  public takeRemovals(): boolean {
    const { removals } = this;

    this.removals = false;

    return removals;
  }

  public takeOutermostRoots(): Set<Element> {
    const added = new Set(this.addedRoots);

    this.addedRoots.clear();

    return new Set(
      [...added].filter((root) => root.isConnected && !isInsideOneOf(added, flatParent(root))),
    );
  }

  public takeTouched(): TouchedPlace[] {
    const touched = [...this.touched.values()];

    this.touched.clear();

    return touched;
  }

  public clear(): void {
    this.addedRoots.clear();
    this.touched.clear();
    this.rewritten.clear();
  }

  private noteText(node: Node): void {
    if (!(node instanceof Text) || !node.parentNode) return;

    const parent = flatParent(node) ?? node.parentNode;
    const owner = this.deps.ownerOf(node);

    if (!owner) {
      if (hasLetters(node.data)) this.touch(parent, false);

      return;
    }

    if (!this.deps.isRewritten(owner, node)) return;

    this.rewritten.set(owner.value, owner);
    this.touch(parent, true);
  }

  private noteChildren(record: MutationRecord, wholeContent: boolean): void {
    for (const node of record.removedNodes) this.noteRemoved(node, record.target);

    for (const node of record.addedNodes) {
      if (!(node instanceof Element && isReadAlone(node))) this.noteInline(node, record.target);
      else if (wholeContent) this.touch(record.target, false, node);
      else this.addedRoots.add(node);
    }
  }

  private noteInline(node: Node, target: Node): void {
    const parent = flatParent(node) ?? target;

    if (hasLetters(node.textContent ?? "")) this.touch(parent, false);

    for (const boundary of boundariesIn(node)) this.touch(parent, false, boundary);
  }

  private noteRemoved(node: Node, from: Node): void {
    this.removals = true;

    for (const text of inlineTexts(node)) {
      const owner = this.deps.ownerOf(text);

      if (!owner) continue;

      this.rewritten.set(owner.value, owner);
      this.touch(from, true);

      for (const slot of innerSlots(from)) this.touch(slot, true);
    }
  }

  private touch(node: Node, alreadyRead: boolean, root?: Element): void {
    const known = this.touched.get(node) ?? { node, alreadyRead: false, roots: [] };

    known.alreadyRead ||= alreadyRead;

    if (root) known.roots.push(root);

    this.touched.set(node, known);
  }
}
