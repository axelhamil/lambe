import { Result } from "@lambe/kernel/result";
import type { ChosenText, ChosenTexts } from "./ports/chosen-texts";

export type Refusal = "private" | "empty";

export function chosenText(
  texts: ChosenTexts,
  sent: string | undefined,
): Result<ChosenText, Refusal> {
  const read = texts.selected();

  if (read.kind === "text") return Result.ok(read.selected);

  if (read.kind === "private") return Result.fail("private");

  const text = sent ?? "";

  if (text.trim() !== "") return Result.ok({ text, box: () => undefined });

  const typed = texts.typed();

  return typed === undefined ? Result.fail("empty") : Result.ok(typed);
}

export function writesAlone({ replace, isFocused }: ChosenText): boolean {
  return replace !== undefined && isFocused !== undefined;
}
