const FIELDS = "input, textarea, select";

export function isTyping(event: Event): boolean {
  const [target] = event.composedPath();

  if (!(target instanceof HTMLElement)) return false;

  return target.isContentEditable || target.matches(FIELDS);
}
