const TAB_STOPS =
  "button:not(:disabled):not([tabindex='-1']), input:not(:disabled):not([tabindex='-1'])";

function tabStops(panel: ParentNode): HTMLElement[] {
  return [...panel.querySelectorAll<HTMLElement>(TAB_STOPS)];
}

export function firstTabStop(panel: ParentNode): HTMLElement | undefined {
  return tabStops(panel)[0];
}

function cycleTabStops(shadow: ShadowRoot, backwards: boolean): void {
  const stops = tabStops(shadow);
  const current = stops.findIndex((stop) => stop.isSameNode(shadow.activeElement));
  const from = backwards && current < 0 ? 0 : current;
  const next = (from + (backwards ? -1 : 1) + stops.length) % stops.length;

  stops[next]?.focus();
}

export function keepTabInside(host: HTMLElement, close: () => void): void {
  host.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || (event.key !== "Escape" && event.key !== "Tab")) return;

    event.preventDefault();

    if (event.key === "Escape") close();
    else if (host.shadowRoot !== null) cycleTabStops(host.shadowRoot, event.shiftKey);
  });
}
