import { Option } from "@lambe/kernel/option";
import {
  foreignLanguageOf,
  isTooShortToDetect,
  shouldSkipBlock,
} from "@lambe/translation/domain/language/skip-policy";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { Block } from "@lambe/translation/domain/text/block";
import { textSlots } from "@lambe/translation/domain/text/block-translation";
import { hasNothingToTranslate } from "@lambe/translation/domain/text/nothing-to-translate";

export function textOf(block: Block): string {
  return textSlots(block.nodes).join("");
}

export function contentLength(block: Block): number {
  return textOf(block).trim().length;
}

export function isWrittenIn(
  target: LanguageCode,
  block: Block,
  detected: Option<LanguageCode>,
): boolean {
  return shouldSkipBlock({
    declared: block.language,
    detected,
    target,
    charCount: contentLength(block),
  });
}

export function needsNoTranslation(block: Block, target: LanguageCode): boolean {
  if (hasNothingToTranslate(textSlots(block.nodes), target)) return true;

  return isTooShortToDetect(contentLength(block)) && isWrittenIn(target, block, Option.none());
}

export function languageOf(
  block: Block,
  detected: Option<LanguageCode>,
  page: Option<LanguageCode>,
): Option<LanguageCode> {
  const foreign = foreignLanguageOf({
    declared: block.language,
    detected,
    page,
    charCount: contentLength(block),
  });

  return foreign.isSome() ? foreign : page;
}
