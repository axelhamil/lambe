import type { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type {
  BatchTranslateOptions,
  BatchTranslator,
} from "@lambe/translation/application/ports/batch-translator";
import type { CachePolicy } from "@lambe/translation/domain/contract/cache-policy";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import {
  needsSurroundings,
  type Surroundings,
} from "@lambe/translation/domain/contract/surroundings";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { BlockSegment, Outcomes } from "../../domain/batch/batch-reading";
import type { PageTranslation } from "../../domain/translation/page-translation.aggregate";
import type { PageSurface } from "../ports/page-surface";
import type { LanguageTriage } from "../sessions/language-triage";
import type { PageVisit } from "../sessions/page-visits";

export interface BatchContext {
  visit: PageVisit;
  cachePolicy: CachePolicy;
}

export class BlockTranslator {
  public constructor(
    private readonly translator: BatchTranslator,
    private readonly surface: PageSurface,
    private readonly page: PageTranslation,
    private readonly triage: LanguageTriage,
  ) {}

  public async translate(
    segments: BlockSegment[],
    { visit, cachePolicy }: BatchContext,
    options: BatchTranslateOptions,
  ): Promise<Result<Outcomes, ProviderError>> {
    const page = await visit.source;
    const outcomes: Outcomes = new Map();

    for (const [first, ...others] of this.byLanguage(segments, page)) {
      if (first === undefined) continue;

      const alike = [first, ...others];
      const replies = await this.translator.translate(
        {
          segments: alike.map(({ id, markup }) => ({ id, markup })),
          source: this.triage.languageOf(first.block, page),
          target: this.page.targetLanguage(),
          brief: visit.brief,
          cachePolicy,
          surroundings: this.surroundingsOf(alike),
        },
        options,
      );

      if (replies.isFailure) return Result.fail(replies.getError());

      for (const outcome of replies.getValue()) outcomes.set(outcome.id, outcome);
    }

    return Result.ok(outcomes);
  }

  private byLanguage(segments: BlockSegment[], page: Option<LanguageCode>): BlockSegment[][] {
    const groups = Map.groupBy(segments, ({ block }) =>
      this.triage
        .languageOf(block, page)
        .map(({ value }) => value)
        .unwrapOr(""),
    );

    return [...groups.values()];
  }

  private surroundingsOf(segments: BlockSegment[]): Surroundings | undefined {
    const [first] = segments;

    if (first?.block.role !== "main") return undefined;

    if (!needsSurroundings(segments.map(({ markup }) => markup))) return undefined;

    return this.surface.readSurroundings(first.block.id);
  }
}
