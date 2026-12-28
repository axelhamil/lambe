const EASING = "cubic-bezier(0.23, 1, 0.32, 1)";

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function glideFrom(
  before: DOMRect,
  element: HTMLElement,
  options: KeyframeAnimationOptions,
): Animation | undefined {
  if (prefersReducedMotion()) return undefined;

  const after = element.getBoundingClientRect();
  const start = `translate(${before.left - after.left}px, ${before.top - after.top}px)`;

  return element.animate([{ transform: start }, { transform: "translate(0px, 0px)" }], {
    easing: EASING,
    ...options,
  });
}
