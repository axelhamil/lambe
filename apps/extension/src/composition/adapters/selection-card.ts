import { languageName } from "@lambe/translation/domain/language/language-name";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { writesAlone } from "../../application/selection/chosen-text";
import type { SelectionCardPort } from "../../application/selection/ports/selection-card";
import { copyText } from "../../infrastructure/dom/copy-text";
import type { CardLanguage } from "../../presentation/selection/card-view";
import {
  mountSelectionCard,
  type SelectionCard,
  type SelectionCardDeps,
} from "../../presentation/selection/selection-card";
import { t } from "../../presentation/shell/i18n/t";
import { catalogUiText } from "../../presentation/shell/i18n/ui-text";
import { pageGroundAt } from "../../presentation/shell/page/page-ground";

export type CardEvents = Pick<SelectionCardDeps, "retry" | "openSettings" | "onClose">;

const REFUSED = { private: "card.private", empty: "card.empty" } as const;

function languageOf({ value }: LanguageCode): CardLanguage {
  return { code: value, name: languageName(value, [chrome.i18n.getUILanguage()]) };
}

export function selectionCard(ctx: ContentScriptContext, events: CardEvents): SelectionCardPort {
  let mounted: SelectionCard | undefined;

  const mount = (): SelectionCard => {
    const card = mountSelectionCard({
      ...events,
      text: catalogUiText,
      groundAt: pageGroundAt,
      copy: copyText,
    });

    ctx.onInvalidated(card.destroy);

    return card;
  };

  const open: SelectionCard["open"] = (selection) => {
    mounted ??= mount();
    mounted.open(selection);
  };

  return {
    open(chosen, target) {
      const { box, replace, isRich } = chosen;

      open({ language: languageOf(target), box, replace, isRich, isWriting: writesAlone(chosen) });
    },
    refuse(reason, target) {
      open({ language: languageOf(target), box: () => undefined });
      mounted?.render({ kind: "notice", message: t(REFUSED[reason]) });
    },
    render: (view) => mounted?.render(view),
    close: () => mounted?.close(),
  };
}
