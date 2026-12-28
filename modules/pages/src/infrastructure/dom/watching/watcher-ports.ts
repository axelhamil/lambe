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
