import { Option } from "@lambe/kernel/option";

const UNSPACED = String.raw`\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}`;

const WHOLE_WORDS = new RegExp(String.raw`^.*[\s${UNSPACED}]`, "su");

const REST_OF_WORD = new RegExp(String.raw`^[^\s${UNSPACED}]+`, "u");

const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

function widthOf(character: string): number {
  return WIDE.test(character) ? 2 : 1;
}

export function totalWidth(text: string): number {
  return [...text].reduce((sum, character) => sum + widthOf(character), 0);
}

function afterWidth(text: string, width: number): string {
  let left = width;
  let index = 0;

  for (const character of text) {
    if (left <= 0) break;

    left -= widthOf(character);
    index += character.length;
  }

  const startsInsideWord = /\S$/u.test(text.slice(0, index));
  const rest = text.slice(index);

  return (startsInsideWord ? rest.replace(REST_OF_WORD, "") : rest).trim();
}

export function draftText(source: string, written: string): Option<string> {
  const words = WHOLE_WORDS.exec(written)?.[0].trim() ?? "";

  if (words === "") return Option.none();

  const rest = afterWidth(source, totalWidth(words) + 1);

  return Option.some(rest === "" ? words : `${words} ${rest}`);
}
