const SETTLES_MS = 60;

const EVERY_BLANK = /[\s\u200b\ufeff]+/g;

export function pause(ms = 0): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function settled(): Promise<void> {
  return pause(SETTLES_MS);
}

export function isSameText(left: string, right: string): boolean {
  return left.replaceAll(EVERY_BLANK, "") === right.replaceAll(EVERY_BLANK, "");
}

function paste(editor: Element, text: string): boolean {
  const clipboardData = new DataTransfer();

  clipboardData.setData("text/plain", text);

  return !editor.dispatchEvent(
    new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
  );
}

export function insertText(text: string): boolean {
  return document.execCommand("insertText", false, text);
}

export function insertInEditor(editor: Element, text: string): boolean {
  return (text.includes("\n") && paste(editor, text)) || insertText(text);
}
