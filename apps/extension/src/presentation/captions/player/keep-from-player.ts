const PLAYER_EVENTS = [
  "keydown",
  "keyup",
  "keypress",
  "pointerdown",
  "mousedown",
  "mouseup",
  "click",
  "dblclick",
  "contextmenu",
  "wheel",
];

const keepAll = (): boolean => true;

export function keepFromPlayer(
  host: HTMLElement,
  isKept: (event: Event) => boolean = keepAll,
): void {
  const keep = (event: Event): void => {
    if (isKept(event)) event.stopPropagation();
  };

  for (const type of PLAYER_EVENTS) host.addEventListener(type, keep, { passive: true });
}
