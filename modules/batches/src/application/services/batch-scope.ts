import type { BatchRequest } from "@lambe/translation/domain/contract/batch-request";
import type { GlossaryEntry } from "../../domain/glossary/glossary";
import type { BatchLimits } from "../../domain/piece/budget";
import type { BatchAssembly } from "./batch-assembly";

export interface BatchScope {
  request: BatchRequest;
  glossary: GlossaryEntry[];
  limits: BatchLimits;
  assembly: BatchAssembly;
  wantsDrafts: boolean;
  signal: AbortSignal | undefined;
}

export function withoutSurroundings(scope: BatchScope): BatchScope {
  return { ...scope, request: { ...scope.request, surroundings: undefined } };
}
