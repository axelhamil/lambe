const STEPS: Record<string, (index: number, count: number) => number> = {
  ArrowDown: (index, count) => (index + 1) % count,
  ArrowUp: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_index, count) => count - 1,
};

export function itemAfterKey(
  { key, target }: { key: string; target: EventTarget },
  items: HTMLElement[],
): HTMLElement | undefined {
  if (!(target instanceof HTMLElement)) return undefined;

  const focused = Math.max(items.indexOf(target), 0);

  return items[STEPS[key]?.(focused, items.length) ?? -1];
}
