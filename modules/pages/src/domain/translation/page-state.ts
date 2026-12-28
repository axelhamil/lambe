import type { ProviderError } from "@lambe/translation/domain/contract/provider-error";

export interface PageProgress {
  done: number;
  total: number;
}

export type PageState =
  | { kind: "original" }
  | { kind: "translating"; progress?: PageProgress }
  | { kind: "translated"; untranslated?: number }
  | { kind: "error"; error: ProviderError };

export interface PageStanding {
  isComplete: boolean;
  untranslated: number;
  progress: PageProgress;
}

export function translatingState(progress: PageProgress): PageState {
  return progress.done > 0 ? { kind: "translating", progress } : { kind: "translating" };
}

export function stateAt({ isComplete, untranslated, progress }: PageStanding): PageState {
  if (!isComplete) return translatingState(progress);

  return untranslated > 0 ? { kind: "translated", untranslated } : { kind: "translated" };
}
