import { Option } from "@lambe/kernel/option";
import { Result } from "@lambe/kernel/result";
import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { CachePolicy } from "@lambe/translation/domain/contract/cache-policy";
import type {
  CaptionBrief,
  ContentBrief,
  PageBrief,
} from "@lambe/translation/domain/contract/content-brief";
import {
  type ProviderError,
  providerError,
} from "@lambe/translation/domain/contract/provider-error";
import type { SegmentRequest } from "@lambe/translation/domain/contract/segment";
import type { Surroundings } from "@lambe/translation/domain/contract/surroundings";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";

type PageBriefInput = Omit<PageBrief, "sourceLanguage"> & { sourceLanguage: string | null };

export interface TranslateBatchInput {
  segments: SegmentRequest[];
  source: string | null;
  target: string;
  brief: PageBriefInput | CaptionBrief;
  cachePolicy: CachePolicy;
  surroundings?: Surroundings | undefined;
}

function optionalCode(value: string | null): Result<Option<LanguageCode>, string> {
  if (value === null) return Result.ok(Option.none());

  return LanguageCode.create(value).map((code) => Option.some(code));
}

function briefOf(brief: TranslateBatchInput["brief"]): Result<ContentBrief, string> {
  if (brief.kind === "captions") return Result.ok(brief);

  return optionalCode(brief.sourceLanguage).map((sourceLanguage) => ({ ...brief, sourceLanguage }));
}

export function invalidBatchRequest(reason: string): ProviderError {
  return providerError("PROVIDER_BAD_RESPONSE", `Invalid translate batch request: ${reason}`);
}

export function batchRequestOf(input: TranslateBatchInput): Result<BatchRequest, ProviderError> {
  return optionalCode(input.source)
    .flatMap((source) =>
      LanguageCode.create(input.target).flatMap((target) =>
        briefOf(input.brief).map((brief) => ({ ...input, source, target, brief })),
      ),
    )
    .mapError(invalidBatchRequest);
}
