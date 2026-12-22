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

export function keepFromPlayer(host: HTMLElement): void {
  for (const type of PLAYER_EVENTS)
    host.addEventListener(type, (event) => event.stopPropagation(), { passive: true });
}
