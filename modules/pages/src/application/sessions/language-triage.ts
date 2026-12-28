import type { Option } from "@lambe/kernel/option";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import { isTooShortToDetect } from "@lambe/translation/domain/language/skip-policy";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { Block } from "@lambe/translation/domain/text/block";
import { hasNothingToTranslate } from "@lambe/translation/domain/text/nothing-to-translate";
import {
  contentLength,
  isWrittenIn,
  languageOf,
  needsNoTranslation,
  textOf,
} from "../../domain/block/block-language";
import type { PageBlocks } from "./page-blocks";

export class LanguageTriage {
  private lastSorting: Promise<unknown> = Promise.resolve();

  public constructor(
    private readonly blocks: PageBlocks,
    private readonly detector: LanguageDetector,
    private target: LanguageCode,
  ) {}

  public targetLanguage(): LanguageCode {
    return this.target;
  }

  public retarget(target: LanguageCode): void {
    this.target = target;
  }

  public isPlain(block: Block): boolean {
    return needsNoTranslation(block, this.target);
  }

  public isPlainText(text: string): boolean {
    return hasNothingToTranslate([text], this.target);
  }

  public languageOf(block: Block, page: Option<LanguageCode>): Option<LanguageCode> {
    return languageOf(block, this.blocks.notedLanguage(block.id.value), page);
  }

  public withoutTargetLanguage(batch: Block[]): Promise<Block[]> {
    const startedNow = this.sort(batch);

    return this.inArrivalOrder(startedNow);
  }

  private inArrivalOrder<T>(sorting: Promise<T>): Promise<T> {
    const turn = this.lastSorting.then(() => sorting);

    this.lastSorting = turn.catch(() => undefined);

    return turn;
  }

  private async sort(batch: Block[]): Promise<Block[]> {
    const skips = await Promise.all(batch.map((block) => this.isInTargetLanguage(block)));

    return batch.filter((_, index) => skips[index] !== true);
  }

  private async isInTargetLanguage(block: Block): Promise<boolean> {
    if (isTooShortToDetect(contentLength(block))) return false;

    const detected = await this.detector.detect(textOf(block));

    this.blocks.noteLanguage(block.id.value, detected);

    return isWrittenIn(this.target, block, detected);
  }
}
