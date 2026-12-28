import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { SurfaceListener } from "../../../application/ports/page-surface";
import { LABEL_ATTRIBUTES } from "../page-labels/label-element";
import type { BlockReader, ReadStep } from "../reading/block-reader";
import type { ReadBlock } from "../reading/read-block";
import { isInsideOneOf } from "../tree/flat-tree";
import { BlockProximity, type Followed, type FollowedBlock } from "./block-proximity";
import { PageChanges } from "./page-changes";
import { type CalmPlace, WaitingPlaces } from "./waiting-places";
import { watchTarget } from "./watch-target";
import type { MutationPort, WatcherPorts } from "./watcher-ports";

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

const SLICE_MS = 8;

const followedBlock = (read: ReadBlock): FollowedBlock => ({
  id: read.block.id,
  read,
  target: watchTarget(read),
});

export class BlockWatcher {
  private readonly mutations: MutationPort;
  private readonly proximity: BlockProximity;
  private readonly changes: PageChanges;
  private readonly places: WaitingPlaces;
  private readonly jobs: Generator<ReadStep>[] = [];
  private alarmAt = Number.POSITIVE_INFINITY;
  private scheduled = false;
  private suppressing = false;
  private stopped = false;

  public constructor(private readonly deps: BlockWatcherDeps) {
    const { listener, ports, reader } = deps;

    this.places = new WaitingPlaces(() => ports.now());
    this.changes = new PageChanges({
      ownerOf: (text) => reader.ownerOf(text),
      isRewritten: (id, text) => deps.isRewritten(id, text),
    });
    this.mutations = ports.mutations((records) => this.collect(records));
    this.proximity = new BlockProximity(ports, (id, rank) => listener.onProximity(id, rank));
  }

  public start(initial: ReadBlock[]): void {
    this.mutations.observe(this.deps.root, MUTATION_OPTIONS);
    this.observeOpened();
    this.follow(initial.map(followedBlock));
  }

  public stop(): void {
    this.stopped = true;
    this.mutations.disconnect();
    this.proximity.stop();
    this.changes.clear();
    this.places.clear();
    this.jobs.length = 0;
  }

  public catchUp(): void {
    this.collect(this.mutations.takeRecords());
    this.dropDetached();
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

  public follow(found: Followed[]): void {
    this.proximity.follow(found);
  }

  public forget(ids: BlockId[]): void {
    if (ids.length === 0) return;

    this.proximity.unfollow(ids);
    this.deps.listener.onDetached(ids);
    this.deps.onDetached(ids);
  }

  public isOnScreen(key: string): boolean {
    return this.proximity.isOnScreen(key);
  }

  private observeOpened(): void {
    for (const root of this.deps.reader.takeOpened()) {
      this.mutations.observe(root, MUTATION_OPTIONS);
      this.deps.onOpened(root);
    }
  }

  private collect(records: MutationRecord[]): void {
    if (this.suppressing || this.stopped) return;

    this.deps.onRecords(records);
    this.changes.note(records);
    this.forget(this.changes.takeRewritten());

    if (!this.changes.isEmpty()) this.requestRead();
  }

  private dropDetached(): void {
    if (!this.changes.takeRemovals()) return;

    this.forget(this.proximity.detached((read) => this.deps.isAttached(read)));
  }

  private requestRead(): void {
    if (this.scheduled) return;

    this.scheduled = true;
    this.deps.ports.nextFrame(() => this.flush());
  }

  private flush(): void {
    this.scheduled = false;

    if (this.stopped) return;

    this.dropDetached();

    const roots = this.changes.takeOutermostRoots();

    this.settleTouched(roots);

    const added = [...roots].filter((root) => !this.places.willRead(root));

    this.jobs.push(this.stepsOf(this.places.takeCalm(), added));
    this.readSlice();
    this.setAlarm();
  }

  private settleTouched(added: ReadonlySet<Element>): void {
    for (const { node, alreadyRead, roots } of this.changes.takeTouched()) {
      const container = node.isConnected ? this.deps.reader.containerOf(node) : null;

      if (!container) continue;

      const willBeRead = isInsideOneOf(added, container) || this.places.willRead(container);

      if (alreadyRead || !willBeRead) this.places.wait(container, alreadyRead, roots);
    }
  }

  private setAlarm(): void {
    const wait = this.places.nextCalmIn();

    if (wait === undefined) return;

    const at = this.deps.ports.now() + wait;

    if (at >= this.alarmAt) return;

    this.alarmAt = at;
    this.deps.ports.after(wait, () => {
      this.alarmAt = Number.POSITIVE_INFINITY;

      if (!this.stopped) this.requestRead();
    });
  }

  private *stepsOf(calm: CalmPlace[], added: Element[]): Generator<ReadStep> {
    for (const { container, roots } of calm) {
      if (container.isConnected) yield* this.deps.reader.walkOwnText(container);

      yield* this.stepsUnder(roots);
    }

    yield* this.stepsUnder(added);
  }

  private *stepsUnder(roots: Element[]): Generator<ReadStep> {
    for (const root of roots) if (root.isConnected) yield* this.deps.reader.walk(root);
  }

  private readSlice(): void {
    const { now } = this.deps.ports;
    const deadline = now() + SLICE_MS;
    const found: FollowedBlock[] = [];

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

  private take(step: ReadStep, found: FollowedBlock[]): void {
    if (step.kind === "block") found.push(followedBlock(step.read));

    if (step.kind !== "changed") return;

    this.forget(step.ids);
    this.places.wait(step.container, true);
  }

  private announce(found: FollowedBlock[]): void {
    if (found.length === 0) return;

    const reads = found.map(({ read }) => read);

    this.deps.onRead(reads);
    this.deps.listener.onBlocks(reads.map(({ block }) => block));
    this.follow(found);
  }
}
