export interface PageTexts {
  main: string[];
  menus: string[];
}

export interface ProbeReport {
  firstWordsAt: number | null;
  meanWordsAt: number | null;
  longestTaskMs: number;
  layoutShift: number;
  heightFlips: number;
  firstBlockAt: number | null;
  screenDoneAt: number | null;
  mainDoneAt: number | null;
  mainBlocks: number;
  mainLeft: number;
  screenBlocks: number;
  screenLeft: number;
  blocks: number;
  left: number;
  leftSamples: string[];
}

export interface AheadReport {
  aheadBlocks: number;
  aheadLeft: number;
}

export interface Probe {
  lastChangeAt(): number;
  texts(): PageTexts;
  ahead(): AheadReport;
  scrollSteps(): number;
  scrollTo(step: number): void;
  report(): ProbeReport;
}

declare global {
  interface Window {
    lambeBench?: Probe;
  }
}

export function installProbe(excluded: string, mainText: string, menus: string): void {
  const before = new Map<Element, string>();
  const onScreen = new Set<Element>();
  const nextScreen = new Set<Element>();
  const firstWordsAt = new Map<Element, number>();
  const changedAt = new Map<Element, number>();
  const heights = new Map<Element, { height: number; grew: boolean | undefined }>();
  let heightFlips = 0;
  let longestTaskMs = 0;
  let layoutShift = 0;
  const roots: (Element | ShadowRoot)[] = [document.body];
  let lastChangeAt = Date.now();

  const blockOf = (node: Node): Element | null => {
    let element = node instanceof Element ? node : node.parentElement;

    while (element?.parentElement) {
      const { display } = getComputedStyle(element);

      if (display !== "contents" && !display.startsWith("inline")) return element;

      element = element.parentElement;
    }

    return element;
  };

  const textsUnder = (root: Node): Text[] => {
    if (root instanceof Text) return [root];

    if (root instanceof Element && root.matches(excluded)) return [];

    const shadow = root instanceof Element ? root.shadowRoot : null;

    if (shadow && !roots.includes(shadow)) roots.push(shadow);

    return [...(shadow?.childNodes ?? []), ...root.childNodes].flatMap(textsUnder);
  };

  const snapshot = (): Map<Element, Text[]> => {
    const blocks = new Map<Element, Text[]>();

    for (const text of textsUnder(document.body)) {
      const block = blockOf(text);

      if (!block) continue;

      const texts = blocks.get(block) ?? [];

      texts.push(text);
      blocks.set(block, texts);
    }

    return blocks;
  };

  const rectsOf = (texts: Text[]): DOMRect[] =>
    texts
      .filter((text) => /\p{L}/u.test(text.data))
      .flatMap((text) => {
        const range = document.createRange();

        range.selectNodeContents(text);

        return [...range.getClientRects()];
      });

  const joined = (texts: Text[]): string => texts.map((text) => text.data).join("");

  const scrolls = (element: Element): boolean =>
    element.scrollHeight > element.clientHeight + 1 &&
    /auto|scroll/.test(getComputedStyle(element).overflowY);

  const panelsAround = (block: Element): Element[] => {
    const panels: Element[] = [];

    for (let element = block.parentElement; element; element = element.parentElement) {
      if (element !== document.documentElement && scrolls(element)) panels.push(element);
    }

    return panels;
  };

  const reaches = (rects: DOMRect[], panels: Element[], screensAhead: number): boolean => {
    const zones = [
      new DOMRect(0, 0, innerWidth, innerHeight),
      ...panels.map((panel) => panel.getBoundingClientRect()),
    ];

    return rects.some(
      (rect) =>
        rect.width > 0 &&
        zones.every(
          (zone) =>
            rect.bottom > zone.top &&
            rect.top < zone.bottom + screensAhead * zone.height &&
            rect.right > zone.left &&
            rect.left < zone.right,
        ),
    );
  };

  const initial = snapshot();

  for (const [block, texts] of initial) {
    before.set(block, joined(texts));

    if (getComputedStyle(block).visibility !== "visible") continue;

    const rects = rectsOf(texts);
    const panels = panelsAround(block);

    if (reaches(rects, panels, 0)) onScreen.add(block);
    else if (reaches(rects, panels, 1)) nextScreen.add(block);
  }

  const observer = new MutationObserver((records) => {
    const now = Date.now();
    const touched = new Set(records.map((record) => blockOf(record.target)));

    lastChangeAt = now;

    for (const block of touched) {
      if (!block || !before.has(block)) continue;

      const text = joined(textsUnder(block).filter((node) => blockOf(node) === block));

      if (text === before.get(block)) {
        changedAt.delete(block);
        continue;
      }

      if (!firstWordsAt.has(block)) firstWordsAt.set(block, now);

      changedAt.set(block, now);
    }
  });

  for (const root of roots) {
    observer.observe(root, { childList: true, characterData: true, subtree: true });
  }

  new PerformanceObserver((list) => {
    for (const { duration } of list.getEntries()) longestTaskMs = Math.max(longestTaskMs, duration);
  }).observe({ type: "longtask" });

  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      if ("value" in entry && typeof entry.value === "number") layoutShift += entry.value;
  }).observe({ type: "layout-shift" });

  const resized = new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) {
      const { height } = contentRect;
      const known = heights.get(target);

      if (known === undefined || known.height === height) {
        heights.set(target, known ?? { height, grew: undefined });
        continue;
      }

      const grew = height > known.height;

      if (known.grew !== undefined && known.grew !== grew) heightFlips += 1;

      heights.set(target, { height, grew });
    }
  });

  for (const block of onScreen) resized.observe(block);

  const scrollers = (): Element[] =>
    [document.documentElement, ...document.body.querySelectorAll("*")].filter((element) =>
      element === document.documentElement
        ? element.scrollHeight > element.clientHeight + 1
        : scrolls(element),
    );

  const positions = (): [Element, number][] =>
    scrollers().flatMap((element) => {
      const count = Math.ceil(element.scrollHeight / element.clientHeight) - 1;

      return Array.from({ length: count }, (_, index): [Element, number] => [
        element,
        (index + 1) * element.clientHeight,
      ]);
    });

  let steps: [Element, number][] = [];

  window.lambeBench = {
    lastChangeAt: () => lastChangeAt,
    texts: () => ({
      main: [...before].filter(([block]) => block.matches(mainText)).map(([, text]) => text),
      menus: [...before].filter(([block]) => block.closest(menus)).map(([, text]) => text),
    }),
    ahead: () => ({
      aheadBlocks: nextScreen.size,
      aheadLeft: [...nextScreen].filter((block) => !changedAt.has(block)).length,
    }),
    scrollSteps() {
      steps = positions();

      return steps.length;
    },
    scrollTo(step) {
      const [element, top] = steps[step] ?? [];

      if (element && top !== undefined) element.scrollTop = top;
    },
    report() {
      const visible = [...before].filter(
        ([block]) =>
          block.isConnected &&
          getComputedStyle(block).visibility === "visible" &&
          rectsOf(initial.get(block) ?? []).some((rect) => rect.width > 0 && rect.height > 0),
      );
      const left = visible.filter(([block]) => !changedAt.has(block));
      const screenTimes = [...onScreen].flatMap((block) => changedAt.get(block) ?? []);
      const wordTimes = [...onScreen].flatMap((block) => firstWordsAt.get(block) ?? []);
      const mainBlocks = [...onScreen].filter((block) => block.matches(mainText));
      const mainTimes = mainBlocks.flatMap((block) => changedAt.get(block) ?? []);

      return {
        firstWordsAt: wordTimes.length > 0 ? Math.min(...wordTimes) : null,
        meanWordsAt:
          wordTimes.length > 0
            ? Math.round(wordTimes.reduce((sum, at) => sum + at, 0) / wordTimes.length)
            : null,
        longestTaskMs: Math.round(longestTaskMs),
        layoutShift: Math.round(layoutShift * 1000) / 1000,
        heightFlips,
        firstBlockAt: screenTimes.length > 0 ? Math.min(...screenTimes) : null,
        screenDoneAt: screenTimes.length > 0 ? Math.max(...screenTimes) : null,
        mainDoneAt: mainTimes.length > 0 ? Math.max(...mainTimes) : null,
        mainBlocks: mainBlocks.length,
        mainLeft: mainBlocks.length - mainTimes.length,
        screenBlocks: onScreen.size,
        screenLeft: onScreen.size - screenTimes.length,
        blocks: visible.length,
        left: left.length,
        leftSamples: left.slice(0, 8).map(([, text]) => text.trim().slice(0, 60)),
      };
    },
  };
}
