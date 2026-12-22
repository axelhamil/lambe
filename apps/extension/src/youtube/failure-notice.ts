import type { ViewState } from "@lambe/translation/application/view-state";
import { YOUTUBE_SELECTORS } from "@lambe/translation/infrastructure/youtube/youtube-selectors";
import { type FailureAction, type FailureAdvice, failureAdvice } from "../i18n/failure-advice";
import type { UiText } from "../i18n/ui-text";
import { FAILURE_NOTICE_TAG } from "./controls-lift";
import noticeCss from "./failure-notice.css?raw";
import { keepFromPlayer } from "./keep-from-player";
import { svgElement } from "./svg-element";

export interface FailureNoticeEvents {
  onRetry(): void;
  onSettings(): void;
}

export interface FailureNotice {
  render(state: ViewState): void;
  destroy(): void;
}

const CROSS_PATH = "M4 4l8 8M12 4l-8 8";

function createCross(doc: Document): SVGElement {
  const icon = svgElement(doc, "svg", { viewBox: "0 0 16 16", "aria-hidden": "true" });

  icon.append(svgElement(doc, "path", { d: CROSS_PATH }));

  return icon;
}

function createButton(
  doc: Document,
  className: string,
  content: string | SVGElement,
  onClick: () => void,
): HTMLButtonElement {
  const button = doc.createElement("button");

  button.type = "button";
  button.className = className;
  button.append(content);
  button.addEventListener("click", onClick);

  return button;
}

export function mountFailureNotice(
  doc: Document,
  events: FailureNoticeEvents,
  text: UiText,
): FailureNotice {
  const host = doc.createElement(FAILURE_NOTICE_TAG);
  const root = host.attachShadow({ mode: "open" });
  const style = doc.createElement("style");
  const notice = doc.createElement("div");
  const run: Record<FailureAction, () => void> = {
    retry: () => events.onRetry(),
    settings: () => events.onSettings(),
  };

  const hide = (): void => {
    const player = host.closest<HTMLElement>(YOUTUBE_SELECTORS.player);
    const focused = root.activeElement !== null;

    host.remove();

    if (focused) player?.focus();
  };

  const show = ({ message, action }: FailureAdvice): void => {
    const player = doc.querySelector(YOUTUBE_SELECTORS.player);

    if (player === null) return;

    const sentence = doc.createElement("p");
    const close = createButton(doc, "close", createCross(doc), hide);
    const actions = action
      .map(({ kind, label }) => [createButton(doc, "action", label, run[kind])])
      .unwrapOr([]);

    sentence.setAttribute("role", "alert");
    close.setAttribute("aria-label", text.translate("failure.close"));
    notice.replaceChildren(sentence, ...actions, close);
    player.append(host);
    sentence.textContent = message;
  };

  style.textContent = noticeCss;
  notice.className = "notice";
  root.append(style, notice);
  keepFromPlayer(host);

  return {
    render(state) {
      if (state.kind === "error") show(failureAdvice(state.error, text));
      else hide();
    },
    destroy: hide,
  };
}
