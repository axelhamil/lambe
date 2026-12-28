import { Option } from "@lambe/kernel/option";
import type { ProximityRank } from "@lambe/translation/domain/dispatch/translation-queue";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { SurfaceListener } from "../../../application/ports/page-surface";
import { LABEL_ATTRIBUTES } from "../page-labels/label-element";
import {
  type BlockReader,
  hasLetters,
  holdsBlocks,
  isReadAlone,
  type ReadBlock,
  type ReadStep,
  textsUnder,
} from "../reading/block-reader";
import { flatParent, innerSlots } from "../tree/flat-tree";
import { boundariesIn } from "../tree/shadow-content";
import { ChangePace } from "./change-pace";
import { watchTarget } from "./watch-target";

export interface ProximityEntry {
  target: Element;
  isIntersecting: boolean;
  boundingClientRect?: Pick<DOMRectReadOnly, "width" | "height">;
}

export interface MutationPort {
  observe(target: Node, options: MutationObserverInit): void;
  takeRecords(): MutationRecord[];
  disconnect(): void;
}

export interface IntersectionPort {
  observe(target: Element): void;
  unobserve(target: Element): void;
  disconnect(): void;
}

export interface WatcherPorts {
  mutations(callback: (records: MutationRecord[]) => void): MutationPort;
  intersections(callback: (entries: ProximityEntry[]) => void, lookAhead: string): IntersectionPort;
  nextFrame(callback: () => void): void;
  after(ms: number, callback: () => void): void;
  now(): number;
}

function marginsFor(lookAhead: string): IntersectionObserverInit {
  return "scrollMargin" in IntersectionObserver.prototype
    ? { scrollMargin: lookAhead }
    : { rootMargin: lookAhead };
}

export function browserWatcherPorts(window: Window): WatcherPorts {
  return {
    mutations: (callback) => new MutationObserver(callback),
    intersections: (callback, lookAhead) =>
      new IntersectionObserver(callback, marginsFor(lookAhead)),
    nextFrame: (callback) => {
      window.requestAnimationFrame(callback);
    },
    after: (ms, callback) => {
      window.setTimeout(callback, ms);
    },
    now: () => window.performance.now(),
  };
}

export interface Followed {
  id: BlockId;
  target: Element | null;
  alwaysVisible?: boolean;
}

interface Tracked extends Followed {
  read?: ReadBlock;
}

interface FoundBlock extends Tracked {
  read: ReadBlock;
}

interface Touch {
  alreadyRead: boolean;
  roots: Element[];
}

interface Sighting {
  near?: boolean;
  visible?: boolean;
}

interface BlockWatcherDeps {
  root: Node;
  reader: BlockReader;
  ports: WatcherPorts;
  listener: SurfaceListener;
  onRead: (reads: ReadBlock[]) => void;
  onDetached: (ids: BlockId[]) => void;
  isRewritten: (id: BlockId, text: Text) => boolean;
  isAttached: (read: ReadBlock) => boolean;
  onRecords: (records: MutationRecord[]) => void;
  onOpened: (root: ShadowRoot) => void;
}

const MUTATION_OPTIONS: MutationObserverInit = {
  childList: true,
  characterData: true,
  subtree: true,
  attributes: true,
  attributeFilter: LABEL_ATTRIBUTES,
};

const VISIBLE = Option.some<ProximityRank>(0);

const SLICE_MS = 8;

const ONE_SCREEN_AHEAD = "100% 0px 100% 0px";

const ON_SCREEN_ONLY = "0px";

function rankOf(near: boolean, visible: boolean): Option<ProximityRank> {
  if (visible) return Option.some(0);

  return near ? Option.some(1) : Option.none();
}

function hasNoBox({ isIntersecting, boundingClientRect: box }: ProximityEntry): boolean {
  return !isIntersecting && box !== undefined && box.width === 0 && box.height === 0;
}

const foundBlock = (read: ReadBlock): FoundBlock => ({
  id: read.block.id,
  read,
  target: watchTarget(read),
});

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

function isInside(roots: ReadonlySet<Element>, element: Element | null): boolean {
  for (let el = element; el; el = flatParent(el)) if (roots.has(el)) return true;

  return false;
}

export class BlockWatcher {
  private readonly mutations: MutationPort;
  private readonly near: IntersectionPort;
  private readonly viewport: IntersectionPort;
  private readonly tracked = new Map<string, Tracked>();
  private targets = new WeakMap<Element, Set<string>>();
  private sightings = new WeakMap<Element, Sighting>();
  private readonly sighted = new Set<Element>();
  private sightingScheduled = false;
  private ranks = new WeakMap<Element, Option<ProximityRank>>();
  private readonly lost = new Set<Element>();
  private readonly pace: ChangePace;
  private readonly addedRoots = new Set<Element>();
  private readonly touched = new Map<Node, Touch>();
  private readonly rewritten = new Map<string, BlockId>();
  private readonly waiting = new Map<Element, Set<Element>>();
  private readonly waitingRoots = new Set<Element>();
  private readonly jobs: Generator<ReadStep>[] = [];
  private alarmAt = Number.POSITIVE_INFINITY;
  private removals = false;
  private scheduled = false;
  private suppressing = false;
  private stopped = false;

  public constructor(private readonly deps: BlockWatcherDeps) {
    this.pace = new ChangePace(() => deps.ports.now());
    this.mutations = deps.ports.mutations((records) => this.collect(records));
    this.near = deps.ports.intersections(
      (entries) => this.report(entries, "near"),
      ONE_SCREEN_AHEAD,
    );
    this.viewport = deps.ports.intersections(
      (entries) => this.report(entries, "visible"),
      ON_SCREEN_ONLY,
    );
  }

  public start(initial: ReadBlock[]): void {
    this.mutations.observe(this.deps.root, MUTATION_OPTIONS);
    this.observeOpened();
    this.follow(initial.map(foundBlock));
  }

  private observeOpened(): void {
    for (const root of this.deps.reader.takeOpened()) {
      this.mutations.observe(root, MUTATION_OPTIONS);
      this.deps.onOpened(root);
    }
  }

  public stop(): void {
    this.stopped = true;
    this.mutations.disconnect();
    this.near.disconnect();
    this.viewport.disconnect();
    this.tracked.clear();
    this.targets = new WeakMap();
    this.sightings = new WeakMap();
    this.sighted.clear();
    this.ranks = new WeakMap();
    this.lost.clear();
    this.addedRoots.clear();
    this.touched.clear();
    this.rewritten.clear();
    this.waiting.clear();
    this.waitingRoots.clear();
    this.jobs.length = 0;
  }

  public catchUp(): void {
    this.collect(this.mutations.takeRecords());

    if (this.removals) this.dropDetached();
  }

  public suppress<T>(patch: () => T): T {
    this.collect(this.mutations.takeRecords());
    this.suppressing = true;

    try {
      return patch();
    } finally {
      this.mutations.takeRecords();
      this.suppressing = false;
    }
  }

  private collect(records: MutationRecord[]): void {
    if (this.suppressing || this.stopped) return;

    this.deps.onRecords(records);

    const replaced = replacedWhole(records);

    for (const record of records) {
      if (record.type === "characterData") this.noteText(record.target);
      else if (record.type === "childList") this.noteChildren(record, replaced.has(record.target));
    }

    const rewritten = [...this.rewritten.values()];
    this.rewritten.clear();
    this.forget(rewritten);
    this.schedule();
  }

  private noteText(node: Node): void {
    if (!(node instanceof Text) || !node.parentNode) return;

    const owner = this.deps.reader.ownerOf(node);

    if (!owner) {
      if (hasLetters(node.data)) this.touch(flatParent(node) ?? node.parentNode, false);

      return;
    }

    if (!this.deps.isRewritten(owner, node)) return;

    this.rewritten.set(owner.value, owner);
    this.touch(flatParent(node) ?? node.parentNode, true);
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
      const owner = this.deps.reader.ownerOf(text);

      if (!owner) continue;

      this.rewritten.set(owner.value, owner);
      this.touch(from, true);

      for (const slot of innerSlots(from)) this.touch(slot, true);
    }
  }

  private touch(node: Node, alreadyRead: boolean, root?: Element): void {
    const known = this.touched.get(node) ?? { alreadyRead: false, roots: [] };

    known.alreadyRead ||= alreadyRead;

    if (root) known.roots.push(root);

    this.touched.set(node, known);
  }

  private schedule(): void {
    const idle = this.addedRoots.size === 0 && this.touched.size === 0 && !this.removals;

    if (!idle) this.requestRead();
  }

  private requestRead(): void {
    if (this.scheduled) return;

    this.scheduled = true;
    this.deps.ports.nextFrame(() => this.flush());
  }

  private flush(): void {
    this.scheduled = false;

    if (this.stopped) return;

    if (this.removals) this.dropDetached();

    const roots = this.outermostRoots();

    this.settleTouched(roots);

    const added = [...roots].filter((root) => !isInside(this.waitingRoots, root));

    this.jobs.push(this.stepsOf(this.takeCalm(), added));
    this.readSlice();
    this.setAlarm();
  }

  private outermostRoots(): Set<Element> {
    const added = new Set(this.addedRoots);

    this.addedRoots.clear();

    return new Set(
      [...added].filter((root) => root.isConnected && !isInside(added, flatParent(root))),
    );
  }

  private settleTouched(roots: ReadonlySet<Element>): void {
    for (const [node, { alreadyRead, roots: replaced }] of this.touched) {
      const container = node.isConnected ? this.deps.reader.containerOf(node) : null;

      if (!container) continue;

      if (!alreadyRead && [roots, this.waitingRoots].some((known) => isInside(known, container)))
        continue;

      this.wait(container, alreadyRead, replaced);
    }

    this.touched.clear();
  }

  private wait(container: Element, alreadyRead: boolean, roots: Element[] = []): void {
    this.pace.changed(container, alreadyRead);
    this.waiting.set(container, new Set([...(this.waiting.get(container) ?? []), ...roots]));

    for (const root of roots) this.waitingRoots.add(root);
  }

  private takeCalm(): [Element, Set<Element>][] {
    const calm = [...this.waiting].filter(
      ([container]) => !container.isConnected || this.pace.waitFor(container) <= 0,
    );

    for (const [container, roots] of calm) {
      this.waiting.delete(container);

      for (const root of roots) this.waitingRoots.delete(root);

      this.pace.read(container);
    }

    return calm;
  }

  private setAlarm(): void {
    const waits = [...this.waiting.keys()].map((container) => this.pace.waitFor(container));

    if (waits.length === 0) return;

    const wait = Math.max(
      0,
      waits.reduce((left, right) => Math.min(left, right)),
    );
    const at = this.deps.ports.now() + wait;

    if (at >= this.alarmAt) return;

    this.alarmAt = at;
    this.deps.ports.after(wait, () => {
      this.alarmAt = Number.POSITIVE_INFINITY;

      if (!this.stopped) this.requestRead();
    });
  }

  private *stepsOf(calm: [Element, Set<Element>][], added: Element[]): Generator<ReadStep> {
    for (const [container, roots] of calm) {
      if (container.isConnected) yield* this.deps.reader.walkOwnText(container);

      yield* this.stepsUnder([...roots]);
    }

    yield* this.stepsUnder(added);
  }

  private *stepsUnder(roots: Element[]): Generator<ReadStep> {
    for (const root of roots) if (root.isConnected) yield* this.deps.reader.walk(root);
  }

  private readSlice(): void {
    const { now } = this.deps.ports;
    const deadline = now() + SLICE_MS;
    const found: FoundBlock[] = [];

    for (let job = this.jobs[0]; job; job = this.jobs[0]) {
      const { value: step } = job.next();

      if (!step) this.jobs.shift();
      else this.take(step, found);

      if (now() >= deadline) break;
    }

    this.observeOpened();
    this.announce(found);

    if (this.jobs.length > 0) this.requestRead();
  }

  private take(step: ReadStep, found: FoundBlock[]): void {
    if (step.kind === "block") found.push(foundBlock(step.read));

    if (step.kind !== "changed") return;

    this.forget(step.ids);
    this.wait(step.container, true);
  }

  private announce(found: FoundBlock[]): void {
    if (found.length === 0) return;

    const reads = found.map(({ read }) => read);

    this.deps.onRead(reads);
    this.deps.listener.onBlocks(reads.map(({ block }) => block));
    this.follow(found);
  }

  public follow(found: Tracked[]): void {
    for (const tracked of found) {
      this.tracked.set(tracked.id.value, { ...tracked });

      if (tracked.target) this.target(tracked, tracked.target);
      else this.reportRank(tracked, Option.none());
    }
  }

  private reportRank({ id, alwaysVisible }: Followed, rank: Option<ProximityRank>): void {
    this.deps.listener.onProximity(id, alwaysVisible ? VISIBLE : rank);
  }

  private target(followed: Followed, target: Element): void {
    const { id } = followed;
    const ids = this.targets.get(target);

    if (!ids) {
      this.targets.set(target, new Set([id.value]));
      this.near.observe(target);
      this.viewport.observe(target);

      return;
    }

    ids.add(id.value);
    const rank = this.ranks.get(target);

    if (rank) this.reportRank(followed, rank);
  }

  private dropDetached(): void {
    this.removals = false;
    this.forget(
      [...this.tracked.values()]
        .filter(({ read }) => read && !this.deps.isAttached(read))
        .map(({ id }) => id),
    );
  }

  public forget(ids: BlockId[]): void {
    if (ids.length === 0) return;

    for (const { value } of ids) {
      const tracked = this.tracked.get(value);

      this.tracked.delete(value);

      if (tracked?.target) this.untarget(tracked.target, value);
    }

    this.deps.listener.onDetached(ids);
    this.deps.onDetached(ids);
  }

  public isOnScreen(key: string): boolean {
    const target = this.tracked.get(key)?.target;

    return target ? this.ranks.get(target)?.toUndefined() === 0 : false;
  }

  private untarget(target: Element, key: string): void {
    const ids = this.targets.get(target);

    ids?.delete(key);

    if (ids && ids.size > 0) return;

    this.targets.delete(target);
    this.sightings.delete(target);
    this.sighted.delete(target);
    this.ranks.delete(target);
    this.lost.delete(target);
    this.near.unobserve(target);
    this.viewport.unobserve(target);
  }

  private report(entries: ProximityEntry[], zone: keyof Sighting): void {
    if (this.stopped) return;

    for (const entry of entries) {
      if (!this.targets.has(entry.target)) continue;

      const sighting = { ...this.sightings.get(entry.target), [zone]: entry.isIntersecting };

      this.sightings.set(entry.target, sighting);
      this.sighted.add(entry.target);

      if (hasNoBox(entry)) this.lost.add(entry.target);
    }

    if (this.sightingScheduled || this.sighted.size === 0) return;

    this.sightingScheduled = true;
    this.deps.ports.nextFrame(() => this.rerank());
  }

  private rerank(): void {
    this.sightingScheduled = false;

    if (this.stopped) return;

    this.followShownText();

    const sighted = [...this.sighted];
    this.sighted.clear();

    for (const target of sighted) {
      const ids = this.targets.get(target);
      const sighting = this.sightings.get(target);

      if (!ids || sighting?.near === undefined || sighting.visible === undefined) continue;

      const rank = rankOf(sighting.near, sighting.visible);
      const previous = this.ranks.get(target);

      this.ranks.set(target, rank);

      if (previous !== undefined && previous.toUndefined() === rank.toUndefined()) continue;

      for (const key of ids) {
        const tracked = this.tracked.get(key);

        if (tracked) this.reportRank(tracked, rank);
      }
    }
  }

  private followShownText(): void {
    const lost = [...this.lost];
    this.lost.clear();

    for (const key of lost.flatMap((target) => [...(this.targets.get(target) ?? [])])) {
      const tracked = this.tracked.get(key);
      const target = tracked?.read && watchTarget(tracked.read);

      if (!tracked?.target || !target || target === tracked.target) continue;

      this.untarget(tracked.target, key);
      tracked.target = target;
      this.target(tracked, target);
    }
  }
}
