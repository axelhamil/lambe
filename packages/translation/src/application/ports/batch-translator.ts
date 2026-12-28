import type { Result } from "@lambe/kernel/result";
import type { BatchRequest } from "../../domain/contract/batch-request";
import type { ProviderError } from "../../domain/contract/provider-error";
import type { SegmentDraft, SegmentOutcome } from "../../domain/contract/segment";

export interface BatchTranslateOptions {
  onOutcome?: (outcome: SegmentOutcome) => void;
  onDraft?: (draft: SegmentDraft) => void;
  signal?: AbortSignal;
}

export interface BatchTranslator {
  translate(
    request: BatchRequest,
    options?: BatchTranslateOptions,
  ): Promise<Result<SegmentOutcome[], ProviderError>>;
}
