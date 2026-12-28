import { ChangePace } from "../watching/change-pace";
import type { WatcherPorts } from "../watching/watcher-ports";
import { LABEL_SELECTOR } from "./label-element";
import type { PageLabel, PageLabels } from "./page-labels";

interface LabelWatcherDeps {
  labels: PageLabels;
  ports: WatcherPorts;
  onFound: (labels: PageLabel[]) => void;
  onLost: (labels: PageLabel[]) => void;
}

function changedElement({ type, target }: MutationRecord): Element | null {
  if (type === "attributes") return target instanceof Element ? target : null;

  const element = target instanceof Element ? target : target.parentElement;

  return element?.localName === "title" ? element : null;
}

const paceKeyOf = (element: Element): Element =>
  element.localName === "title" ? element.ownerDocument.documentElement : element;

export class LabelWatcher {
  private readonly pace: ChangePace;
  private readonly added = new Set<ParentNode>();
  private readonly changed = new Set<Element>();
  private readonly waiting = new Set<Element>();
  private removals = false;
  private requested = false;
  private alarmed = false;
  private stopped = false;

  public constructor(private readonly deps: LabelWatcherDeps) {
    this.pace = new ChangePace(() => deps.ports.now());
  }

  public stop(): void {
    this.stopped = true;
    this.added.clear();
    this.changed.clear();
    this.waiting.clear();
  }

  public note(records: MutationRecord[]): void {
    for (const record of records) {
      const element = changedElement(record);

      if (element && this.concerns(element)) {
        this.deps.labels.giveBackIfSent(element);
        this.changed.add(element);
      }

      for (const node of record.addedNodes) if (node instanceof Element) this.added.add(node);

      this.removals ||= record.removedNodes.length > 0;
    }

    if (this.added.size > 0 || this.changed.size > 0 || this.removals) this.request();
  }

  public look(root: ShadowRoot): void {
    if (this.deps.labels.unreadUnder(root).length === 0) return;

    this.added.add(root);
    this.request();
  }

  private concerns(element: Element): boolean {
    return element.matches(LABEL_SELECTOR) || this.deps.labels.labelOf(element) !== undefined;
  }

  private request(): void {
    if (this.requested || this.stopped) return;

    this.requested = true;
    this.deps.ports.nextFrame(() => this.flush());
  }

  private flush(): void {
    this.requested = false;

    if (this.stopped) return;

    this.dropDetached();
    this.settleAdded();
    this.settleChanged();
    this.readCalm();
    this.setAlarm();
  }

  private dropDetached(): void {
    if (!this.removals) return;

    this.removals = false;
    this.lose(this.deps.labels.all().filter(({ element }) => !element.isConnected));
  }

  private settleAdded(): void {
    for (const root of this.added) {
      if (!root.isConnected) continue;

      for (const element of this.deps.labels.unreadUnder(root)) this.wait(element, false);
    }

    this.added.clear();
  }

  private settleChanged(): void {
    for (const element of this.changed) {
      const label = this.deps.labels.labelOf(element);

      if (label && this.deps.labels.isUntouched(label)) continue;

      if (label) this.lose([label]);

      this.wait(element, label !== undefined);
    }

    this.changed.clear();
  }

  private lose(labels: PageLabel[]): void {
    if (labels.length === 0) return;

    for (const label of labels) this.deps.labels.release(label);

    this.deps.onLost(labels);
  }

  private wait(element: Element, alreadyRead: boolean): void {
    this.pace.changed(paceKeyOf(element), alreadyRead);
    this.waiting.add(element);
  }

  private readCalm(): void {
    const calm = [...this.waiting].filter((element) => this.waitFor(element) <= 0);

    for (const element of calm) {
      this.waiting.delete(element);
      this.pace.read(paceKeyOf(element));
    }

    const found = this.deps.labels.read(calm);

    if (found.length > 0) this.deps.onFound(found);
  }

  private setAlarm(): void {
    if (this.alarmed || this.waiting.size === 0) return;

    const waits = [...this.waiting].map((element) => this.waitFor(element));

    this.alarmed = true;
    this.deps.ports.after(
      waits.reduce((left, right) => Math.min(left, right)),
      () => {
        this.alarmed = false;
        this.request();
      },
    );
  }

  private waitFor(element: Element): number {
    return this.pace.waitFor(paceKeyOf(element));
  }
}
