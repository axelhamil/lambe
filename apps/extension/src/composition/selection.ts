import { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import { readSelection } from "@lambe/selection/infrastructure/dom/selected-text";
import { rememberHiddenFields } from "@lambe/selection/infrastructure/dom/sensitive-field";
import { readTyped } from "@lambe/selection/infrastructure/dom/typed-text";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { SelectionTurn } from "../application/selection/sessions/selection-turn";
import { CloseSelectionUseCase } from "../application/selection/use-cases/close-selection.use-case";
import { RetrySelectionUseCase } from "../application/selection/use-cases/retry-selection.use-case";
import {
  type TranslateChosenTextDeps,
  TranslateChosenTextUseCase,
} from "../application/selection/use-cases/translate-chosen-text.use-case";
import { connectWorker } from "../infrastructure/messaging/connect-worker";
import { selectionCard } from "./adapters/selection-card";
import { selectionRequests } from "./adapters/selection-requests";

export interface SelectionDeps
  extends Pick<TranslateChosenTextDeps, "settings" | "readPage" | "targetOr"> {
  detector: LanguageDetector;
  openSettings(): void;
}

export function createSelection(
  ctx: ContentScriptContext,
  { detector, openSettings, ...deps }: SelectionDeps,
): TranslateChosenTextUseCase {
  rememberHiddenFields(ctx.signal);

  const turn = new SelectionTurn();
  const requests = selectionRequests(new PortBatchTranslator(connectWorker), detector);
  const closeSelection = new CloseSelectionUseCase(turn, requests);
  const retrySelection = new RetrySelectionUseCase(requests);
  const card = selectionCard(ctx, {
    retry: () => void retrySelection.execute(),
    openSettings,
    onClose: () => closeSelection.execute(),
  });

  return new TranslateChosenTextUseCase({
    ...deps,
    turn,
    requests,
    card,
    texts: { selected: readSelection, typed: readTyped },
  });
}
