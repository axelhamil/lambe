import { Option } from "@lambe/kernel/option";
import type { TranslatedRole } from "../block/block";
import type { BlockId } from "../block/value-objects/block-id.vo";

export type ProximityRank = 0 | 1;

export interface QueueStep {
  role: TranslatedRole;
  rank: ProximityRank;
}

interface QueueEntry extends QueueStep {
  id: BlockId;
  position: number;
}

export interface TextMeasure {
  letters: number;
  length: number;
}

interface FirstCandidate extends TextMeasure {
  entry: QueueEntry;
  order: number;
}

export const VISIBLE_MAIN_TEXT: QueueStep = { role: "main", rank: 0 };

const ROLE_ORDER: Record<TranslatedRole, number> = { main: 0, side: 1, menu: 2 };

const MIN_REAL_TEXT_LETTERS = 12;

const FIRST_REQUEST_LENGTH = 300;

function compare(left: QueueEntry, right: QueueEntry): number {
  return (
    ROLE_ORDER[left.role] - ROLE_ORDER[right.role] ||
    left.rank - right.rank ||
    left.position - right.position
  );
}

const isReal = (candidate: FirstCandidate): number =>
  candidate.letters >= MIN_REAL_TEXT_LETTERS ? 1 : 0;

function firstPriority(left: FirstCandidate, right: FirstCandidate): number {
  return isReal(right) - isReal(left) || left.length - right.length || left.order - right.order;
}

function startOf(candidates: FirstCandidate[]): FirstCandidate[] {
  let length = 0;

  return candidates.filter((candidate, index) => {
    length += candidate.length;

    return index === 0 || length <= FIRST_REQUEST_LENGTH;
  });
}

const belongsTo = (entry: QueueEntry, step: QueueStep): boolean =>
  entry.role === step.role && entry.rank === step.rank;

export class TranslationQueue {
  private readonly entries = new Map<string, QueueEntry>();

  public enqueue(id: BlockId, rank: ProximityRank, role: TranslatedRole, position: number): void {
    this.entries.set(id.value, { id, rank, role, position });
  }

  public drop(id: BlockId): void {
    this.entries.delete(id.value);
  }

  public nextStep(): Option<QueueStep> {
    const [first] = [...this.entries.values()].sort(compare);

    return Option.fromNullable(first).map(({ role, rank }) => ({ role, rank }));
  }

  public holds(step: QueueStep): boolean {
    return [...this.entries.values()].some((entry) => belongsTo(entry, step));
  }

  public take(max: number, step?: QueueStep): BlockId[] {
    return this.remove(this.ordered(step).slice(0, Math.max(0, max)));
  }

  public takeFirst(
    size: number,
    step: QueueStep,
    measure: (id: BlockId) => TextMeasure,
  ): BlockId[] {
    const candidates = this.ordered(step);
    const shortest = candidates
      .map((entry, order): FirstCandidate => ({ entry, order, ...measure(entry.id) }))
      .sort(firstPriority)
      .slice(0, Math.max(0, size));
    const chosen = new Set(startOf(shortest).map((candidate) => candidate.entry));

    return this.remove(candidates.filter((entry) => chosen.has(entry)));
  }

  public size(): number {
    return this.entries.size;
  }

  private ordered(step?: QueueStep): QueueEntry[] {
    return [...this.entries.values()]
      .filter((entry) => !step || belongsTo(entry, step))
      .sort(compare);
  }

  private remove(entries: QueueEntry[]): BlockId[] {
    for (const entry of entries) this.entries.delete(entry.id.value);

    return entries.map((entry) => entry.id);
  }
}
