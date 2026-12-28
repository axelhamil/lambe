interface Held {
  keys: Set<string>;
  before: string | null;
  during: string | null;
  minHeight: string;
  priority: string;
}

export class HeldHeights {
  private readonly held = new Map<HTMLElement, Held>();

  public constructor(private readonly window: Window) {}

  public hold(key: string, element: Element | null | undefined): void {
    if (!(element instanceof HTMLElement)) return;

    const known = this.held.get(element);

    if (known) {
      known.keys.add(key);

      return;
    }

    const { height } = this.window.getComputedStyle(element);

    if (!height.endsWith("px")) return;

    const { style } = element;
    const before = element.getAttribute("style");
    const minHeight = style.getPropertyValue("min-height");
    const priority = style.getPropertyPriority("min-height");

    style.setProperty("min-height", height);
    this.held.set(element, {
      keys: new Set([key]),
      before,
      during: element.getAttribute("style"),
      minHeight,
      priority,
    });
  }

  public release(key: string): void {
    for (const [element, held] of this.held) {
      if (!held.keys.delete(key) || held.keys.size > 0) continue;

      this.held.delete(element);
      restore(element, held);
    }
  }

  public releaseAll(): void {
    for (const [element, held] of this.held) restore(element, held);

    this.held.clear();
  }
}

function restore(element: HTMLElement, held: Held): void {
  if (element.getAttribute("style") !== held.during) {
    element.style.setProperty("min-height", held.minHeight, held.priority);

    return;
  }

  if (held.before === null) element.removeAttribute("style");
  else element.setAttribute("style", held.before);
}
