function showsVideo(element: Element | null): boolean {
  if (!element) return false;

  return element.matches("video") || element.querySelector("video") !== null;
}

export function followVideoFullscreen(
  listener: (fullscreen: boolean) => void,
  signal: AbortSignal,
): void {
  const follow = (): void => listener(showsVideo(document.fullscreenElement));

  document.addEventListener("fullscreenchange", follow, { signal });
  follow();
}
