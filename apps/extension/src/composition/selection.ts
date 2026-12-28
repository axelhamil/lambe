import { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import { readSelection } from "@lambe/selection/infrastructure/dom/selected-text";
import { rememberHiddenFields } from "@lambe/selection/infrastructure/dom/sensitive-field";
import { readTyped } from "@lambe/selection/infrastructure/dom/typed-text";
import { createSelection } from "@lambe/selection/selection.module";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { SelectionTurn } from "../application/selection/sessions/selection-turn";
import { CloseSelectionUseCase } from "../application/selection/use-cases/close-selection.use-case";
import {
  type TranslateChosenTextDeps,
  TranslateChosenTextUseCase,
} from "../application/selection/use-cases/translate-chosen-text.use-case";
import { connectWorker } from "../infrastructure/messaging/connect-worker";
import { selectionCard } from "./adapters/selection-card";

export interface SelectionDeps
  extends Pick<TranslateChosenTextDeps, "settings" | "readPage" | "targetOr"> {
  detector: LanguageDetector;
  openSettings(): void;
}

export function selectionTranslator(
  ctx: ContentScriptContext,
  { detector, openSettings, ...deps }: SelectionDeps,
): TranslateChosenTextUseCase {
  rememberHiddenFields(ctx.signal);

  const translator = new PortBatchTranslator(connectWorker);
  const selection = createSelection({ translator, capacity: translator, detector });
  const turn = new SelectionTurn();
  const closeSelection = new CloseSelectionUseCase({
    turn,
    cancel: selection.cancel,
    closeConnection: () => translator.close(),
  });
  const card = selectionCard(ctx, {
    retry: () => void selection.retry.execute(),
    openSettings,
    onClose: () => closeSelection.execute(),
  });

  return new TranslateChosenTextUseCase({
    ...deps,
    chooseDirection: selection.chooseDirection,
    translate: selection.translate,
    turn,
    card,
    warmUp: () => translator.warmUp(),
    texts: { selected: readSelection, typed: readTyped },
  });
}
