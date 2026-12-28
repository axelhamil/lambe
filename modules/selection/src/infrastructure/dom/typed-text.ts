import type { SelectedText, TypedText } from "./chosen-text";
import { editorText, holdsRichContent } from "./editor-text";
import { fieldText } from "./field-text";
import { editorAround, focusedElement, isTextField, type TextField } from "./focused-text";
import { isSensitive } from "./sensitive-field";
import { insertInEditor, isSameText, pause, settled } from "./write-text";

const CODE_EDITORS = ".CodeMirror, .monaco-editor, .ace_editor, .xterm";

const PROSE_FIELDS = "textarea, input[type=text], input[type=search], input:not([type])";

function typedInField(field: TextField): TypedText | undefined {
  if (!field.matches(PROSE_FIELDS) || isSensitive(field)) return undefined;

  const typed = fieldText(field, 0, field.value.length);

  return typed && { ...typed, isRich: false, isFocused: () => focusedElement() === field };
}

function selectAll(editor: HTMLElement, text: string): boolean {
  const selection = document.getSelection();

  selection?.selectAllChildren(editor);

  if (isSameText(selection?.toString() ?? "", text)) return true;

  selection?.collapseToEnd();

  return false;
}

function writerOf(editor: HTMLElement, text: string): NonNullable<SelectedText["replace"]> {
  const holds = (expected: string): boolean =>
    editor.isConnected && isSameText(editorText(editor), expected);

  return async (translation) => {
    if (!holds(text)) return false;

    editor.focus({ preventScroll: true });

    if (!selectAll(editor, text)) return false;

    await pause();

    if (!holds(text) || !insertInEditor(editor, translation)) return false;

    await settled();

    return holds(translation);
  };
}

function typedInEditor(editor: HTMLElement): TypedText | undefined {
  const text = editorText(editor);

  if (text.trim() === "") return undefined;

  const isRich = holdsRichContent(editor);

  return {
    text,
    box: () => editor.getBoundingClientRect(),
    isTyped: true,
    isRich,
    isFocused: () => editorAround(focusedElement()) === editor,
    replace: isRich ? undefined : writerOf(editor, text),
  };
}

export function readTyped(): TypedText | undefined {
  const focused = focusedElement();

  if (!focused || focused.closest(CODE_EDITORS)) return undefined;

  if (isTextField(focused)) return typedInField(focused);

  const editor = editorAround(focused);

  return editor && typedInEditor(editor);
}
