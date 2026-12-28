import { Result } from "@lambe/kernel/result";
import type { BatchTranslateOptions } from "@lambe/translation/application/ports/batch-translator";
import type { TranslationProvider } from "@lambe/translation/application/ports/translation-provider";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";
import type { SegmentOutcome } from "@lambe/translation/domain/contract/segment";
import { firstAttempt } from "../../domain/attempt/attempt";
import type { CutStreak } from "../../domain/attempt/cut-streak";
import { cachedMarkup } from "../../domain/cache/cached-markup";
import { type GlossaryEntry, glossaryFor } from "../../domain/glossary/glossary";
import { batchLimits } from "../../domain/piece/budget";
import { batchesOf, type Piece } from "../../domain/piece/piece";
import { planPieces } from "../../domain/piece/piece-plan";
import type { PromptAdapter } from "../../domain/prompt/prompt-adapter";
import type { SegmentGroup } from "../../domain/segment/segment-group";
import { batchRequestOf, type TranslateBatchInput } from "../dto/translate-batch.dto";
import type { Hasher } from "../ports/hasher";
import type { TranslationCache } from "../ports/translation-cache";
import { AttemptRunner } from "../services/attempt-runner";
import { BatchAssembly } from "../services/batch-assembly";
import type { BatchScope } from "../services/batch-scope";
import { SegmentCache } from "../services/segment-cache";
import { SentenceRepair } from "../services/sentence-repair";
import { TranslationModel } from "../services/translation-model";

export interface TranslateBatchDeps {
  provider: TranslationProvider;
  cache: TranslationCache;
  hasher: Hasher;
  prompt: PromptAdapter;
  cuts: CutStreak;
  contextTokens: number;
  maxSegmentsPerBatch: number;
  guidelines: string;
  glossary: GlossaryEntry[];
}

type TranslateBatchOutcome = Promise<Result<SegmentOutcome[], ProviderError>>;

export class TranslateBatchUseCase {
  private readonly cache: SegmentCache;
  private readonly model: TranslationModel;
  private readonly attempts: AttemptRunner;
  private readonly repair: SentenceRepair;

  public constructor(private readonly deps: TranslateBatchDeps) {
    this.cache = new SegmentCache(deps.cache, deps.hasher, deps.provider, deps.guidelines);
    this.model = new TranslationModel(deps.provider, deps.prompt, deps.guidelines);
    this.attempts = new AttemptRunner(this.model, deps.cuts);
    this.repair = new SentenceRepair(this.attempts);
  }

  public async execute(
    input: TranslateBatchInput,
    options: BatchTranslateOptions = {},
  ): TranslateBatchOutcome {
    const request = batchRequestOf(input);

    if (request.isFailure) return Result.fail(request.getError());

    return this.translate(request.getValue(), options);
  }

  private async translate(
    request: BatchRequest,
    options: BatchTranslateOptions,
  ): TranslateBatchOutcome {
    const glossary = glossaryFor(this.deps.glossary, request.brief.host, request.target);
    const groups = await this.cache.groupsOf(request, glossary);
    const cached = await this.cache.read(groups, request.cachePolicy);

    const scope = this.scopeOf(request, glossary, options);
    const pieces = this.piecesToTranslate(groups, cached, scope);
    const translated = await this.translatePieces(pieces, scope);

    await scope.assembly.flushed();

    return translated.map(() => scope.assembly.outcomes(groups, request.segments));
  }

  private scopeOf(
    request: BatchRequest,
    glossary: GlossaryEntry[],
    options: BatchTranslateOptions,
  ): BatchScope {
    const { contextTokens, maxSegmentsPerBatch } = this.deps;
    const overheadTokens = this.model.overheadTokens(request, glossary);

    return {
      request,
      glossary,
      limits: batchLimits(contextTokens, overheadTokens, maxSegmentsPerBatch),
      assembly: new BatchAssembly(this.cache, options),
      wantsDrafts: options.onDraft !== undefined && request.brief.kind === "page",
      signal: options.signal,
    };
  }

  private piecesToTranslate(
    groups: SegmentGroup[],
    cached: Map<string, string>,
    scope: BatchScope,
  ): Piece[] {
    return groups.flatMap((group) => {
      const known = cached.get(group.key);

      if (known === undefined) return this.plannedPieces(group, scope);

      const markup = cachedMarkup(group.markup, known);

      scope.assembly.settle(group, Result.ok({ markup, fromCache: true }));

      return [];
    });
  }

  private plannedPieces(group: SegmentGroup, { assembly, limits }: BatchScope): Piece[] {
    const plan = planPieces(group, limits.pieceTokens);

    if (plan.isFailure) {
      assembly.settle(group, Result.fail(plan.getError()));

      return [];
    }

    assembly.plan(group, plan.getValue());

    return plan.getValue().pieces;
  }

  private async translatePieces(
    pieces: Piece[],
    scope: BatchScope,
  ): Promise<Result<void, ProviderError>> {
    for (const batch of batchesOf(pieces, scope.limits)) {
      const translated = await this.attempts.translate(firstAttempt(batch), scope);

      if (translated.isFailure) return translated;
    }

    return this.repair.repairAll(scope);
  }
}
