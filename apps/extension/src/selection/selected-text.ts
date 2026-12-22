export interface SelectedText {
  text: string;
  box(): DOMRect | undefined;
  replace?(translation: string): Promise<boolean>;
}

export type SelectionRead =
  { kind: "text"; selected: SelectedText } | { kind: "private" } | { kind: "nothing" };

type TextField = HTMLInputElement | HTMLTextAreaElement;

const NOTHING: SelectionRead = { kind: "nothing" };

function focusedElement(): Element | null {
  let focused = document.activeElement;

  while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;

  return focused;
}

function isTextField(element: Element | null): element is TextField {
  return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
}

function holdsPassword(field: TextField): boolean {
  return field.type === "password" || /password/i.test(field.getAttribute("autocomplete") ?? "");
}

function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve));
}

async function insert(translation: string): Promise<boolean> {
  await nextTask();

  return document.execCommand("insertText", false, translation);
}

function readField(field: TextField): SelectionRead {
  const { selectionStart: start, selectionEnd: end } = field;
  const text = field.value.slice(start ?? 0, end ?? 0);

  if (start === null || end === null || text.trim() === "") return NOTHING;

  const box = (): DOMRect => field.getBoundingClientRect();

  if (field.readOnly || field.disabled) return { kind: "text", selected: { text, box } };

  const replace = async (translation: string): Promise<boolean> => {
    if (!field.isConnected || field.value.slice(start, end) !== text) return false;

    field.focus({ preventScroll: true });
    field.setSelectionRange(start, end);

    return insert(translation);
  };

  return { kind: "text", selected: { text, box, replace } };
}

function editorOf(range: Range): HTMLElement | undefined {
  const { commonAncestorContainer: node } = range;
  const element = node instanceof HTMLElement ? node : node.parentElement;

  if (!element?.isContentEditable) return undefined;

  let editor = element;

  while (editor.parentElement?.isContentEditable) editor = editor.parentElement;

  return editor;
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

    return insert(translation);
  };

  return { kind: "text", selected: { text, box, replace } };
}

export function readSelection(): SelectionRead {
  const focused = focusedElement();

  if (!isTextField(focused)) return readPage(document.getSelection());

  if (holdsPassword(focused)) return { kind: "private" };

  const field = readField(focused);

  return field.kind === "nothing" ? readPage(document.getSelection()) : field;
}
