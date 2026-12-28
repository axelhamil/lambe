import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import { SelectionLanguages } from "./application/services/selection-languages";
import { CurrentSelection } from "./application/sessions/current-selection";
import type { SelectionRequestsDeps } from "./application/sessions/selection-requests";
import { CancelSelectionUseCase } from "./application/use-cases/cancel-selection.use-case";
import { ChooseWritingDirectionUseCase } from "./application/use-cases/choose-writing-direction.use-case";
import { RetrySelectionUseCase } from "./application/use-cases/retry-selection.use-case";
import { TranslateSelectionUseCase } from "./application/use-cases/translate-selection.use-case";

export interface SelectionDeps extends Omit<SelectionRequestsDeps, "languages"> {
  detector: LanguageDetector;
}

export interface SelectionModule {
  chooseDirection: ChooseWritingDirectionUseCase;
  translate: TranslateSelectionUseCase;
  retry: RetrySelectionUseCase;
  cancel: CancelSelectionUseCase;
}

export function createSelection({ detector, ...deps }: SelectionDeps): SelectionModule {
  const current = new CurrentSelection();
  const languages = new SelectionLanguages(detector);

  return {
    chooseDirection: new ChooseWritingDirectionUseCase(languages),
    translate: new TranslateSelectionUseCase(current, { ...deps, languages }),
    retry: new RetrySelectionUseCase(current),
    cancel: new CancelSelectionUseCase(current),
  };
}
