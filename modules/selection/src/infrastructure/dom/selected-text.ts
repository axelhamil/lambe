import type { SelectedText } from "./chosen-text";
import { fieldText } from "./field-text";
import { editorAround, focusedElement, isTextField } from "./focused-text";
import { isSensitive } from "./sensitive-field";
import { insertInEditor, pause } from "./write-text";

export type SelectionRead =
  { kind: "text"; selected: SelectedText } | { kind: "private" } | { kind: "nothing" };

const NOTHING: SelectionRead = { kind: "nothing" };

function editorOf({ commonAncestorContainer: node }: Range): HTMLElement | undefined {
  return editorAround(node instanceof HTMLElement ? node : node.parentElement);
}

function readPage(selection: Selection | null): SelectionRead {
  const text = selection?.toString() ?? "";

  if (!selection || selection.rangeCount === 0 || text.trim() === "") return NOTHING;

  const range = selection.getRangeAt(0).cloneRange();
  const content = range.toString();
  const editor = editorOf(range);
  const box = (): DOMRect => range.getBoundingClientRect();

  if (!editor) return { kind: "text", selected: { text, box } };

  const replace = async (translation: string): Promise<boolean> => {
    if (!editor.isConnected || range.toString() !== content) return false;

    editor.focus({ preventScroll: true });
    selection.removeAllRanges();
    selection.addRange(range);
    await pause();

    return insertInEditor(editor, translation);
  };

  const around = (): string => editor.textContent;

  return { kind: "text", selected: { text, box, isTyped: true, around, replace } };
}

export function readSelection(): SelectionRead {
  const focused = focusedElement();

  if (!isTextField(focused)) return readPage(document.getSelection());

  if (isSensitive(focused)) return { kind: "private" };

  const { selectionStart, selectionEnd } = focused;
  const selected = fieldText(focused, selectionStart ?? 0, selectionEnd ?? 0);

  return selected ? { kind: "text", selected } : readPage(document.getSelection());
}
