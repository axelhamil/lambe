import { textSlots } from "@lambe/translation/domain/text/block-translation";
import { hasLetters } from "@lambe/translation/domain/text/letters";
import type { ReadBlock } from "../reading/read-block";

export function sentText(read: ReadBlock, text: Text): string {
  return textSlots(read.block.nodes)[read.textNodes.indexOf(text)] ?? "";
}

export function isLoneNumber(read: ReadBlock, text: Text): boolean {
  const { parentNode: parent } = text;

  if (parent?.childNodes.length !== 1 || hasLetters(sentText(read, text))) return false;

  return [...read.groups.values()].some((group) => group === parent);
}
