import { PortBatchTranslator } from "@lambe/batches/infrastructure/messaging/port-batch-translator";
import {
  SelectionTranslation,
  type SelectionTranslationDeps,
  type SelectionView,
} from "@lambe/selection/application/sessions/selection-translation";
import {
  type WritingDirection,
  type WritingPlace,
  writingDirectionOf,
} from "@lambe/selection/application/use-cases/writing-direction";
import type { ChosenText } from "@lambe/selection/infrastructure/dom/chosen-text";
import { readSelection } from "@lambe/selection/infrastructure/dom/selected-text";
import { rememberHiddenFields } from "@lambe/selection/infrastructure/dom/sensitive-field";
import { readTyped } from "@lambe/selection/infrastructure/dom/typed-text";
import type { SettingsStore } from "@lambe/settings/infrastructure/chrome/settings-store";
import { languageName } from "@lambe/translation/domain/language/language-name";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { loadRuntimeConfig } from "../application/runtime-config";
import { copyText } from "../infrastructure/dom/copy-text";
import { connectWorker } from "../infrastructure/messaging/connect-worker";
import type { CardLanguage } from "../presentation/selection/card-view";
import {
  mountSelectionCard,
  type SelectionCard,
  type SelectionCardDeps,
} from "../presentation/selection/selection-card";
import { t } from "../presentation/shell/i18n/t";
import { catalogUiText } from "../presentation/shell/i18n/ui-text";
import { pageGroundAt } from "../presentation/shell/page/page-ground";

export interface SelectionDeps {
  store: SettingsStore;
  detector: SelectionTranslationDeps["detector"];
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
  let card: SelectionCard | undefined;
  let current: SelectionTranslation | undefined;
  let turn = 0;

  const stop = (): void => {
    turn += 1;
    current?.cancel();
    current = undefined;
    translator.close();
  };

  const events: CardEvents = {
    retry: () => void current?.start(),
    openSettings: deps.openSettings,
    onClose: stop,
  };

  const directionOf = async (
    { text, isTyped, around }: ChosenText,
    place: WritingPlace,
  ): Promise<Partial<WritingDirection> & Pick<WritingDirection, "to">> =>
    isTyped ? writingDirectionOf(text, { ...place, around }, deps.detector) : { to: place.reading };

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
    current = new SelectionTranslation(
      {
        translator,
        capacity: translator,
        detector: deps.detector,
        brief: page.brief,
        target: to,
        typedIn: from,
        maxConcurrency: config.provider.concurrency,
        maxSegmentsPerRequest: config.maxSegmentsPerRequest,
      },
      text,
      (view) => void show(view),
    );
    await current.start();
  };
}
