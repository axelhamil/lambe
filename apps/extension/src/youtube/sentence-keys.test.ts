import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import type { SentenceJump } from "@lambe/translation/domain/caption/sentence-jump";
import { listenSentenceKeys } from "./sentence-keys";

const onJump = mock((_jump: SentenceJump) => {});

let stop = (): void => undefined;

function press(key: string, init: KeyboardEventInit = {}, target: Element = document.body): void {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true, ...init }),
  );
}

function jumps(): SentenceJump[] {
  return onJump.mock.calls.map(([jump]) => jump);
}

beforeEach(() => {
  onJump.mockClear();
  stop = listenSentenceKeys(document, onJump);
});

afterEach(() => {
  stop();
  document.body.replaceChildren();
});

test("each_key_asks_for_its_sentence_with_or_without_caps_lock", () => {
  press("p");
  press("r");
  press("n");
  press("N");
  press("k");

  expect(jumps()).toEqual(["previous", "replay", "next", "next"]);
});

test("a_modifier_or_a_held_key_is_left_alone", () => {
  press("N", { shiftKey: true });
  press("r", { ctrlKey: true });
  press("p", { metaKey: true });
  press("n", { altKey: true });
  press("n", { repeat: true });

  expect(jumps()).toEqual([]);
});

test("typing_and_menus_keep_their_keys", () => {
  document.body.innerHTML = `
    <input>
    <textarea></textarea>
    <div contenteditable="true"></div>
    <div role="menu"><div role="menuitem" tabindex="0"></div></div>
    <div role="dialog"><button type="button"></button></div>
    <div class="ytp-popup"><div tabindex="0"></div></div>`;

  for (const target of document.body.querySelectorAll("*")) press("n", {}, target);

  expect(jumps()).toEqual([]);
});
