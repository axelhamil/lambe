import type { SentenceJump } from "@lambe/captions/domain/sentence/sentence-jump";
import type { MessageKey } from "../../shell/i18n/t";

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
