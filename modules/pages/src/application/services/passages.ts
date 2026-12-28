import type { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { SurfaceView } from "../ports/page-surface";

export type PassagesListener = (waiting: BlockId[]) => void;

export class Passages {
  private readonly asked = new Map<string, BlockId>();
  private readonly views = new Map<string, SurfaceView>();
  private readonly listeners = new Set<PassagesListener>();
  private announced = "";

  public follow(listener: PassagesListener): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  public ask(id: BlockId): void {
    this.asked.set(id.value, id);
    this.announce(this.waiting());
  }

  public answer(key: string): void {
    if (this.asked.delete(key)) this.announce(this.waiting());
  }

  public isAsked(key: string): boolean {
    return this.asked.has(key);
  }

  public waiting(): BlockId[] {
    return [...this.asked.values()];
  }

  public rest(): void {
    this.announce([]);
  }

  public viewOf(key: string): SurfaceView | undefined {
    return this.views.get(key);
  }

  public show(key: string, view: SurfaceView): void {
    this.views.set(key, view);
  }

  public holdsTranslation(): boolean {
    return this.asked.size > 0 || [...this.views.values()].includes("translated");
  }

  public forget(key: string): void {
    this.views.delete(key);
    this.answer(key);
  }

  public clear(): void {
    this.views.clear();
    this.asked.clear();
    this.rest();
  }

  private announce(waiting: BlockId[]): void {
    const keys = waiting.map(({ value }) => value).join(" ");

    if (keys === this.announced) return;

    this.announced = keys;

    for (const listener of this.listeners) listener(waiting);
  }
}
