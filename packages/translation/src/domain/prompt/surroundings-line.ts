import type { PromptInput } from "./prompt-adapter";

export function surroundingsLines({ surroundings }: PromptInput): string[] {
  const { section = "", previous = "" } = surroundings ?? {};
  const places = [
    previous === "" ? "" : `right after "${previous}"`,
    section === "" ? "" : `in the section "${section}"`,
  ].filter((place) => place !== "");

  if (places.length === 0) return [];

  return [
    `This text comes ${places.join(", ")}. Use it to choose the right meaning, never translate it or repeat it.`,
  ];
}
