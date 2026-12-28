import { Option } from "@lambe/kernel/option";
import type { ProximityRank } from "@lambe/translation/domain/dispatch/translation-queue";
import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { ReadBlock } from "../reading/read-block";
import { watchTarget } from "./watch-target";
import type { IntersectionPort, ProximityEntry, WatcherPorts } from "./watcher-ports";

export interface Followed {
  id: BlockId;
  target: Element | null;
  alwaysVisible?: boolean;
}

export interface FollowedBlock extends Followed {
  read: ReadBlock;
}

interface Tracked extends Followed {
  read?: ReadBlock;
}

interface Sighting {
  near?: boolean;
  visible?: boolean;
}

type ProximityListener = (id: BlockId, rank: Option<ProximityRank>) => void;

const VISIBLE = Option.some<ProximityRank>(0);

const ONE_SCREEN_AHEAD = "100% 0px 100% 0px";

const ON_SCREEN_ONLY = "0px";

function rankOf(near: boolean, visible: boolean): Option<ProximityRank> {
  if (visible) return Option.some(0);

  return near ? Option.some(1) : Option.none();
}

function hasNoBox({ isIntersecting, boundingClientRect: box }: ProximityEntry): boolean {
  return !isIntersecting && box !== undefined && box.width === 0 && box.height === 0;
}

export class BlockProximity {
  private readonly near: IntersectionPort;
  private readonly viewport: IntersectionPort;
  private readonly followed = new Map<string, Tracked>();
  private targets = new WeakMap<Element, Set<string>>();
  private sightings = new WeakMap<Element, Sighting>();
  private ranks = new WeakMap<Element, Option<ProximityRank>>();
  private readonly sighted = new Set<Element>();
  private readonly lost = new Set<Element>();
  private scheduled = false;
  private stopped = false;

  public constructor(
    private readonly ports: WatcherPorts,
    private readonly onProximity: ProximityListener,
  ) {
    this.near = ports.intersections((entries) => this.sight(entries, "near"), ONE_SCREEN_AHEAD);
    this.viewport = ports.intersections(
      (entries) => this.sight(entries, "visible"),
      ON_SCREEN_ONLY,
    );
  }

  public follow(found: Tracked[]): void {
    for (const block of found) {
      this.followed.set(block.id.value, { ...block });

      if (block.target) this.observe(block, block.target);
      else this.report(block, Option.none());
    }
  }

  public unfollow(ids: BlockId[]): void {
    for (const { value } of ids) {
      const block = this.followed.get(value);

      this.followed.delete(value);

      if (block?.target) this.unobserve(block.target, value);
    }
  }

  public detached(isAttached: (read: ReadBlock) => boolean): BlockId[] {
    return [...this.followed.values()]
      .filter(({ read }) => read && !isAttached(read))
      .map(({ id }) => id);
  }

  public isOnScreen(key: string): boolean {
    const target = this.followed.get(key)?.target;

    return target ? this.ranks.get(target)?.toUndefined() === 0 : false;
  }

  public stop(): void {
    this.stopped = true;
    this.near.disconnect();
    this.viewport.disconnect();
    this.followed.clear();
    this.targets = new WeakMap();
    this.sightings = new WeakMap();
    this.ranks = new WeakMap();
    this.sighted.clear();
    this.lost.clear();
  }

  private report({ id, alwaysVisible }: Followed, rank: Option<ProximityRank>): void {
    this.onProximity(id, alwaysVisible ? VISIBLE : rank);
  }

  private observe(block: Followed, target: Element): void {
    const { id } = block;
    const ids = this.targets.get(target);

    if (!ids) {
      this.targets.set(target, new Set([id.value]));
      this.near.observe(target);
      this.viewport.observe(target);

      return;
    }

    ids.add(id.value);
    const rank = this.ranks.get(target);

    if (rank) this.report(block, rank);
  }

  private unobserve(target: Element, key: string): void {
    const ids = this.targets.get(target);

    ids?.delete(key);

    if (ids && ids.size > 0) return;

    this.targets.delete(target);
    this.sightings.delete(target);
    this.ranks.delete(target);
    this.sighted.delete(target);
    this.lost.delete(target);
    this.near.unobserve(target);
    this.viewport.unobserve(target);
  }

  private sight(entries: ProximityEntry[], zone: keyof Sighting): void {
    if (this.stopped) return;

    for (const entry of entries) {
      if (!this.targets.has(entry.target)) continue;

      const sighting = { ...this.sightings.get(entry.target), [zone]: entry.isIntersecting };

      this.sightings.set(entry.target, sighting);
      this.sighted.add(entry.target);

      if (hasNoBox(entry)) this.lost.add(entry.target);
    }

    if (this.scheduled || this.sighted.size === 0) return;

    this.scheduled = true;
    this.ports.nextFrame(() => this.flush());
  }

  private flush(): void {
    this.scheduled = false;

    if (this.stopped) return;

    this.followShownText();

    const sighted = [...this.sighted];

    this.sighted.clear();

    for (const target of sighted) this.rerank(target);
  }

  private rerank(target: Element): void {
    const ids = this.targets.get(target);
    const sighting = this.sightings.get(target);

    if (!ids || sighting?.near === undefined || sighting.visible === undefined) return;

    const rank = rankOf(sighting.near, sighting.visible);
    const previous = this.ranks.get(target);

    this.ranks.set(target, rank);

    if (previous !== undefined && previous.toUndefined() === rank.toUndefined()) return;

    for (const key of ids) {
      const block = this.followed.get(key);

      if (block) this.report(block, rank);
    }
  }

  private followShownText(): void {
    const lost = [...this.lost];

    this.lost.clear();

    for (const key of lost.flatMap((target) => [...(this.targets.get(target) ?? [])])) {
      const block = this.followed.get(key);
      const target = block?.read && watchTarget(block.read);

      if (!block?.target || !target || target === block.target) continue;

      this.unobserve(block.target, key);
      block.target = target;
      this.observe(block, target);
    }
  }
}
