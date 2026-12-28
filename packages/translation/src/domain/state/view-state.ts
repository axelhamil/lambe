import type { ProviderError } from "../contract/provider-error";

export interface TranslationProgress {
  done: number;
  total: number;
}

export type ViewState<Failure = ProviderError> =
  | { kind: "original" }
  | { kind: "translating"; progress?: TranslationProgress }
  | { kind: "translated"; untranslated?: number }
  | { kind: "error"; error: Failure };

export function isShowingTranslation(state: ViewState<unknown>): boolean {
  return state.kind === "translating" || state.kind === "translated";
}

export function translatedView(untranslated: number): ViewState<never> {
  return untranslated > 0 ? { kind: "translated", untranslated } : { kind: "translated" };
}

export function isTranslatedWith(untranslated: number, state: ViewState<unknown>): boolean {
  return state.kind === "translated" && (state.untranslated ?? 0) === untranslated;
}
