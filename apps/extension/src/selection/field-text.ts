import type { SelectedText } from "./chosen-text";
import type { TextField } from "./focused-text";
import { insertText, isSameText, settled } from "./write-text";

export function fieldText(field: TextField, start: number, end: number): SelectedText | undefined {
  const { value } = field;
  const text = value.slice(start, end);

  if (text.trim() === "") return undefined;

  const box = (): DOMRect => field.getBoundingClientRect();

  if (field.readOnly || field.disabled) return { text, box };

  const replace = async (translation: string): Promise<boolean> => {
    const expected = value.slice(0, start) + translation + value.slice(end);
    const isTooLong = field.maxLength >= 0 && expected.length > field.maxLength;

    if (!field.isConnected || field.value !== value || isTooLong) return false;

    field.focus({ preventScroll: true });
    field.setSelectionRange(start, end);

    if (!insertText(translation)) return false;

    await settled();

    return isSameText(field.value, expected);
  };

  return { text, box, isTyped: true, around: () => value, replace };
}
