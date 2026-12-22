import type { GroundAt } from "../dot/page-ground";
import { viewport } from "../dot/placement";
import type { UiText } from "../i18n/ui-text";
import { createPanel, PAGE_HOST_CSS } from "../panels/panel";
import { type Anchor, cardPlace } from "./card-place";
import type { CardLanguage, CardView } from "./card-view";

export interface CardSelection {
  language: CardLanguage;
  isRich?: boolean;
  isWriting?: boolean;
  box(): Anchor | undefined;
  replace?(translation: string): Promise<boolean>;
}

export interface SelectionCardDeps {
  text: UiText;
  groundAt: GroundAt;
  copy(text: string): Promise<boolean>;
  retry(): void;
  openSettings(): void;
  onClose(): void;
}

export interface SelectionCard {
  open(selection: CardSelection): void;
  render(view: CardView): void;
  close(): void;
  destroy(): void;
}

interface OpenCard {
  opening: number;
  selection: CardSelection;
  dark: boolean;
  returnTo: Element | null;
  anchor(): Anchor;
}

const CARD_TAG = "lambe-card";

const CARD_WIDTH = 384;

const KEPT_FROM_PAGE = ["pointerdown", "mousedown", "click", "keydown", "keyup", "keypress"];

function middleOfView(): Anchor {
  const { width, height } = viewport();

  return { left: width / 2, top: height / 3, bottom: height / 3 };
}

function isOnDark(anchor: Anchor, groundAt: GroundAt): boolean {
  const view = viewport();
  const { side, left, offset } = cardPlace(anchor, CARD_WIDTH, view);

  return groundAt(left, side === "below" ? offset : view.height - offset).dark;
}

export function mountSelectionCard(deps: SelectionCardDeps): SelectionCard {
  const host = document.createElement(CARD_TAG);
  const panel = createPanel(host, PAGE_HOST_CSS);
  const listeners = new AbortController();
  const { signal } = listeners;
  let opened: OpenCard | undefined;
  let openings = 0;

  const close = (): void => {
    if (opened === undefined) return;

    const { returnTo } = opened;
    const focused = document.activeElement === host;

    opened = undefined;
    panel.hide();
    host.remove();

    if (focused && returnTo instanceof HTMLElement) returnTo.focus({ preventScroll: true });

    deps.onClose();
  };

  const show = (view: CardView | undefined): void => {
    if (opened === undefined) return;

    const { opening, selection, anchor, dark } = opened;
    const { text, copy, retry, openSettings } = deps;

    panel.show(
      {
        panel: "selection-card",
        props: {
          opening,
          language: selection.language,
          isRich: selection.isRich ?? false,
          isWriting: selection.isWriting ?? false,
          view,
          text,
          anchor,
          copy,
          replace: selection.replace,
          retry,
          openSettings,
          close,
        },
      },
      dark,
    );
  };

  window.addEventListener(
    "keydown",
    (event) => {
      if (opened === undefined || event.key !== "Escape" || event.isComposing) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    },
    { capture: true, signal },
  );
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (!event.composedPath().includes(host)) close();
    },
    { capture: true, signal },
  );

  for (const type of KEPT_FROM_PAGE)
    host.addEventListener(type, (event) => event.stopPropagation());

  return {
    open(selection) {
      close();
      openings += 1;

      const anchor = (): Anchor => selection.box() ?? middleOfView();

      opened = {
        opening: openings,
        selection,
        anchor,
        dark: isOnDark(anchor(), deps.groundAt),
        returnTo: document.activeElement,
      };
      document.documentElement.append(host);
      show(undefined);
    },
    render: show,
    close,
    destroy() {
      listeners.abort();
      close();
    },
  };
}
