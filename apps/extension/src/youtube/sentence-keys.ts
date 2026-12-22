import type { SentenceJump } from "@lambe/translation/domain/caption/sentence-jump";
import type { MessageKey } from "../i18n/t";
import type { UiText } from "../i18n/ui-text";

export interface SentenceKey {
  key: string;
  jump: SentenceJump;
  label: MessageKey;
}

export const SENTENCE_KEYS: SentenceKey[] = [
  { key: "P", jump: "previous", label: "youtube.sentence.previous" },
  { key: "R", jump: "replay", label: "youtube.sentence.replay" },
  { key: "N", jump: "next", label: "youtube.sentence.next" },
];

const BUSY =
  "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='menu'], [role='listbox'], [role='dialog'], .ytp-popup";

function isBusy(event: Event): boolean {
  return event.composedPath().some((node) => node instanceof Element && node.matches(BUSY));
}

function isPlainPress(event: KeyboardEvent): boolean {
  const modified = event.shiftKey || event.ctrlKey || event.altKey || event.metaKey;

  return !modified && !event.repeat && !event.isComposing;
}

export function listenSentenceKeys(
  doc: Document,
  onJump: (jump: SentenceJump) => void,
): () => void {
  const onKeydown = (event: KeyboardEvent): void => {
    const pressed = SENTENCE_KEYS.find(({ key }) => key === event.key.toUpperCase());

    if (pressed === undefined || !isPlainPress(event) || isBusy(event)) return;

    onJump(pressed.jump);
  };

  doc.addEventListener("keydown", onKeydown);

  return () => doc.removeEventListener("keydown", onKeydown);
}

export function createSentenceHint(doc: Document, text: UiText): HTMLElement {
  const row = doc.createElement("div");
  const name = doc.createElement("span");
  const keys = doc.createElement("div");

  row.className = "setting";
  name.textContent = text.translate("youtube.sentence.label");
  keys.className = "keys";

  for (const { key, label } of SENTENCE_KEYS) {
    const hint = doc.createElement("span");
    const cap = doc.createElement("kbd");

    cap.textContent = key;
    hint.append(cap, text.translate(label));
    keys.append(hint);
  }

  row.append(name, keys);

  return row;
}
