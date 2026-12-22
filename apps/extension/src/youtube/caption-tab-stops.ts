const TAB_STOPS = "button:not([tabindex='-1'])";

function tabStops(panel: ParentNode): HTMLElement[] {
  return [...panel.querySelectorAll<HTMLElement>(TAB_STOPS)];
}

export function firstTabStop(panel: ParentNode): HTMLElement | undefined {
  return tabStops(panel)[0];
}

export function cycleTabStops(shadow: ShadowRoot, backwards: boolean): void {
  const stops = tabStops(shadow);
  const current = stops.findIndex((stop) => stop.isSameNode(shadow.activeElement));
  const next = (current + (backwards ? -1 : 1) + stops.length) % stops.length;

  stops[next]?.focus();
}
