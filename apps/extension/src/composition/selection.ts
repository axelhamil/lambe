import {
  SelectionTranslation,
  type SelectionTranslationDeps,
} from "@lambe/translation/application/selection-translation";
import { languageName } from "@lambe/translation/domain/language/language-name";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import { PortBatchTranslator } from "../adapters/chrome/port-batch-translator";
import paletteCss from "../brand/palette.css?raw";
import { loadRuntimeConfig } from "../config/runtime-config";
import { pageGroundAt } from "../dot/page-ground";
import { t } from "../i18n/t";
import { catalogUiText } from "../i18n/ui-text";
import { connectWorker } from "../messaging/connect-worker";
import { copyText } from "../selection/copy-text";
import { readSelection, type SelectedText } from "../selection/selected-text";
import {
  mountSelectionCard,
  type SelectionCard,
  type SelectionCardDeps,
} from "../selection/selection-card";
import selectionCardCss from "../selection/selection-card.css?raw";
import type { SettingsStore } from "../settings/settings-store";

export interface SelectionDeps {
  store: SettingsStore;
  detector: SelectionTranslationDeps["detector"];
  readBrief(): Promise<SelectionTranslationDeps["brief"]>;
  targetOr(target: LanguageCode): LanguageCode;
  openSettings(): void;
}

type CardEvents = Pick<SelectionCardDeps, "retry" | "openSettings" | "onClose">;

async function mountCard(ctx: ContentScriptContext, events: CardEvents): Promise<SelectionCard> {
  const ui = await createShadowRootUi<SelectionCard>(ctx, {
    name: "lambe-card",
    css: [paletteCss, selectionCardCss].join("\n"),
    mode: "open",
    position: "inline",
    anchor: () => document.documentElement,
    onMount: (_container, shadow) =>
      mountSelectionCard(shadow, {
        ...events,
        text: catalogUiText,
        groundAt: pageGroundAt,
        copy: copyText,
      }),
    onRemove: (card) => card?.destroy(),
  });

  ui.mount();

  if (ui.mounted === undefined) throw new Error("The selection card did not mount.");

  return ui.mounted;
}

function chosenText(sent: string | undefined): SelectedText | string {
  const read = readSelection();

  if (read.kind === "text") return read.selected;

  if (read.kind === "private") return t("card.private");

  const text = sent ?? "";

  return text.trim() === "" ? t("card.empty") : { text, box: () => undefined };
}

export function selectionTranslator(
  ctx: ContentScriptContext,
  deps: SelectionDeps,
): (sent?: string) => Promise<void> {
  const translator = new PortBatchTranslator(connectWorker);
  let card: Promise<SelectionCard> | undefined;
  let current: SelectionTranslation | undefined;

  const stop = (): void => {
    current?.cancel();
    current = undefined;
    translator.close();
  };

  const events: CardEvents = {
    retry: () => void current?.start(),
    openSettings: deps.openSettings,
    onClose: stop,
  };

  return async (sent) => {
    const chosen = chosenText(sent);
    const config = await loadRuntimeConfig(deps.store);
    const target = deps.targetOr(config.target);
    const name = languageName(target.value, [chrome.i18n.getUILanguage()]);

    card ??= mountCard(ctx, events);

    const shown = await card;
    const language = { code: target.value, name };

    if (typeof chosen === "string") {
      shown.open({ language, box: () => undefined });
      shown.render({ kind: "notice", message: chosen });

      return;
    }

    shown.open({ language, box: chosen.box, replace: chosen.replace });
    translator.warmUp();
    current = new SelectionTranslation(
      {
        translator,
        capacity: translator,
        detector: deps.detector,
        brief: await deps.readBrief(),
        target,
        maxConcurrency: config.provider.concurrency,
        maxSegmentsPerRequest: config.maxSegmentsPerRequest,
      },
      chosen.text,
      (view) => shown.render(view),
    );
    await current.start();
  };
}
