import { isInsideOneOf } from "../tree/flat-tree";
import { ChangePace } from "./change-pace";

export interface CalmPlace {
  container: Element;
  roots: Element[];
}

export class WaitingPlaces {
  private readonly pace: ChangePace;
  private readonly places = new Map<Element, Set<Element>>();
  private readonly roots = new Set<Element>();

  public constructor(now: () => number) {
    this.pace = new ChangePace(now);
  }

  public wait(container: Element, alreadyRead: boolean, roots: Element[] = []): void {
    this.pace.changed(container, alreadyRead);
    this.places.set(container, new Set([...(this.places.get(container) ?? []), ...roots]));

    for (const root of roots) this.roots.add(root);
  }

  public willRead(element: Element): boolean {
    return isInsideOneOf(this.roots, element);
  }

  public takeCalm(): CalmPlace[] {
    const calm = [...this.places].filter(
      ([container]) => !container.isConnected || this.pace.waitFor(container) <= 0,
    );

    for (const [container, roots] of calm) {
      this.places.delete(container);

      for (const root of roots) this.roots.delete(root);

      this.pace.read(container);
    }

    return calm.map(([container, roots]) => ({ container, roots: [...roots] }));
  }

  public nextCalmIn(): number | undefined {
    const waits = [...this.places.keys()].map((container) => this.pace.waitFor(container));

    if (waits.length === 0) return undefined;

    return Math.max(
      0,
      waits.reduce((left, right) => Math.min(left, right)),
    );
  }

  public clear(): void {
    this.places.clear();
    this.roots.clear();
  }
}
