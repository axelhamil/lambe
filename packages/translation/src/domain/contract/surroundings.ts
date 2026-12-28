import { textSlots } from "../text/block-translation";
import type { InlineNode } from "../text/inline-node";
import { sentencesOf } from "../text/sentences";

export interface Surroundings {
  section: string;
  previous: string;
}

export const NO_SURROUNDINGS: Surroundings = { section: "", previous: "" };

export function hasSurroundings({ section, previous }: Surroundings = NO_SURROUNDINGS): boolean {
  return section !== "" || previous !== "";
}

const SHORT_REQUEST_LENGTH = 240;

const MAX_SECTION_LENGTH = 100;

const MAX_PREVIOUS_LENGTH = 200;

const textOf = (nodes: InlineNode[]): string =>
  textSlots(nodes).join("").replace(/\s+/gu, " ").trim();

export function needsSurroundings(markups: string[]): boolean {
  return markups.join("").length <= SHORT_REQUEST_LENGTH;
}

export function surroundingsOf(section: InlineNode[], previous: InlineNode[]): Surroundings {
  return {
    section: textOf(section).slice(0, MAX_SECTION_LENGTH),
    previous: textOf(sentencesOf(previous).at(-1) ?? []).slice(-MAX_PREVIOUS_LENGTH),
  };
}
