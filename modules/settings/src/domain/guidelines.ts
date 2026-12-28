export function storedGuidelinesOf(text: string, defaultText: string): string {
  const trimmed = text.trim();

  return trimmed === defaultText ? "" : trimmed;
}
