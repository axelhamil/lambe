import {
  type TranslationProgress,
  translatedView,
  type ViewState,
} from "@lambe/translation/domain/state/view-state";

export interface PageStanding {
  isComplete: boolean;
  untranslated: number;
  progress: TranslationProgress;
}

export function translatingView(progress: TranslationProgress): ViewState {
  return progress.done > 0 ? { kind: "translating", progress } : { kind: "translating" };
}

export function viewAt({ isComplete, untranslated, progress }: PageStanding): ViewState {
  return isComplete ? translatedView(untranslated) : translatingView(progress);
}
