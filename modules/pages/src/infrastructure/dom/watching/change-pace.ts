interface Place {
  reads: number;
  changedAt: number;
}

const FIRST_CALM_MS = 300;

const FORGET_AFTER_MS = 5000;

const calmAfter = (reads: number): number => (reads === 0 ? 0 : FIRST_CALM_MS * 2 ** (reads - 1));

export class ChangePace {
  private readonly places = new WeakMap<Element, Place>();

  public constructor(private readonly now: () => number) {}

  public changed(container: Element, alreadyRead: boolean): void {
    const now = this.now();
    const reads = this.recentReads(container, now);

    this.places.set(container, {
      reads: alreadyRead ? Math.max(1, reads) : reads,
      changedAt: now,
    });
  }

  public read(container: Element): void {
    const place = this.places.get(container);

    if (place) place.reads += 1;
  }

  public waitFor(container: Element): number {
    const place = this.places.get(container);

    return place ? place.changedAt + calmAfter(place.reads) - this.now() : 0;
  }

  private recentReads(container: Element, now: number): number {
    const place = this.places.get(container);

    if (!place) return 0;

    const forgetAfter = Math.max(FORGET_AFTER_MS, 2 * calmAfter(place.reads));

    return now - place.changedAt > forgetAfter ? 0 : place.reads;
  }
}
