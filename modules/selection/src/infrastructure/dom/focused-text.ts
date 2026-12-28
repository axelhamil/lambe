export type TextField = HTMLInputElement | HTMLTextAreaElement;

export function focusedElement(): Element | null {
  let focused = document.activeElement;

  while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;

  return focused;
}

export function isTextField(element: Element | null): element is TextField {
  return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
}

export function editorAround(element: Element | null): HTMLElement | undefined {
  if (!(element instanceof HTMLElement) || !element.isContentEditable) return undefined;

  let editor = element;

  while (editor.parentElement?.isContentEditable) editor = editor.parentElement;

  return editor;
}
