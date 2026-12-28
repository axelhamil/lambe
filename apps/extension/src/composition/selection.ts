import { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import type {
  WritingDirection,
  WritingPlace,
} from "@lambe/selection/application/use-cases/choose-writing-direction.use-case";
import type { SelectionView } from "@lambe/selection/domain/selection-translation/selection-view";
import type { ChosenText } from "@lambe/selection/infrastructure/dom/chosen-text";
import { readSelection } from "@lambe/selection/infrastructure/dom/selected-text";
import { rememberHiddenFields } from "@lambe/selection/infrastructure/dom/sensitive-field";
import { readTyped } from "@lambe/selection/infrastructure/dom/typed-text";
import { createSelection } from "@lambe/selection/selection.module";
import type { LanguageDetector } from "@lambe/translation/application/ports/language-detector";
import { languageName } from "@lambe/translation/domain/language/language-name";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { loadRuntimeConfig } from "../config/runtime-config";
import { pageGroundAt } from "../dot/page-ground";
import { t } from "../i18n/t";
import { catalogUiText } from "../i18n/ui-text";
import { connectWorker } from "../messaging/connect-worker";
import type { CardLanguage } from "../selection/card-view";
import { copyText } from "../selection/copy-text";
import {
  mountSelectionCard,
  type SelectionCard,
  type SelectionCardDeps,
} from "../selection/selection-card";
import type { SettingsStore } from "../settings/settings-store";

export interface SelectionDeps {
  store: SettingsStore;
  detector: LanguageDetector;
  readPage(): Promise<Pick<WritingPlace, "brief" | "seen">>;
  targetOr(target: LanguageCode): LanguageCode;
  openSettings(): void;
}

type CardEvents = Pick<SelectionCardDeps, "retry" | "openSettings" | "onClose">;

function mountCard(ctx: ContentScriptContext, events: CardEvents): SelectionCard {
  const card = mountSelectionCard({
    ...events,
    text: catalogUiText,
    groundAt: pageGroundAt,
    copy: copyText,
  });

  ctx.onInvalidated(card.destroy);

  return card;
}

function chosenText(sent: string | undefined): ChosenText | string {
  const read = readSelection();

  if (read.kind === "text") return read.selected;

  if (read.kind === "private") return t("card.private");

  const text = sent ?? "";

  if (text.trim() !== "") return { text, box: () => undefined };

  return readTyped() ?? t("card.empty");
}

function writesAlone({ replace, isFocused }: ChosenText): boolean {
  return replace !== undefined && isFocused !== undefined;
}

function viewer(
  chosen: ChosenText,
  card: SelectionCard,
  isCurrent: () => boolean,
): (view: SelectionView) => Promise<void> {
  return async (view) => {
    const isWhole = view.kind === "translated" && view.untranslated === 0;

    if (!isWhole || !chosen.replace || !chosen.isFocused?.()) return card.render(view);

    const isReplaced = await chosen.replace(view.text);

    if (!isCurrent()) return;

    if (isReplaced) card.close();
    else card.render({ kind: "not-replaced", text: view.text });
  };
}

function notice(card: SelectionCard, language: CardLanguage, message: string): void {
  card.open({ language, box: () => undefined });
  card.render({ kind: "notice", message });
}

export function selectionTranslator(
  ctx: ContentScriptContext,
  deps: SelectionDeps,
): (sent?: string) => Promise<void> {
  rememberHiddenFields(ctx.signal);

  const translator = new PortBatchTranslator(connectWorker);
  const selection = createSelection({
    translator,
    capacity: translator,
    detector: deps.detector,
  });
  let card: SelectionCard | undefined;
  let turn = 0;

  const stop = (): void => {
    turn += 1;
    selection.cancel.execute();
    translator.close();
  };

  const events: CardEvents = {
    retry: () => void selection.retry.execute(),
    openSettings: deps.openSettings,
    onClose: stop,
  };

  const directionOf = async (
    { text, isTyped, around }: ChosenText,
    place: WritingPlace,
  ): Promise<Partial<WritingDirection> & Pick<WritingDirection, "to">> =>
    isTyped ? selection.chooseDirection.execute(text, { ...place, around }) : { to: place.reading };

  return async (sent) => {
    card?.close();
    turn += 1;

    const mine = turn;
    const chosen = chosenText(sent);
    const config = await loadRuntimeConfig(deps.store);
    const page = await deps.readPage();
    const reading = deps.targetOr(config.target);
    const { from, to } =
      typeof chosen === "string"
        ? { to: reading }
        : await directionOf(chosen, { ...page, reading });

    if (mine !== turn) return;

    card ??= mountCard(ctx, events);

    const shown = card;
    const language = {
      code: to.value,
      name: languageName(to.value, [chrome.i18n.getUILanguage()]),
    };

    if (typeof chosen === "string") return notice(shown, language, chosen);

    const { text, box, replace, isRich } = chosen;
    const show = viewer(chosen, shown, () => mine === turn);

    shown.open({ language, box, replace, isRich, isWriting: writesAlone(chosen) });
    translator.warmUp();
    await selection.translate.execute(
      {
        text,
        brief: page.brief,
        target: to,
        typedIn: from,
        maxConcurrency: config.provider.concurrency,
        maxSegmentsPerRequest: config.maxSegmentsPerRequest,
      },
      (view) => void show(view),
    );
  };
}
