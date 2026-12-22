import type { ViewState } from "@lambe/translation/application/view-state";
import { crossIcon } from "../brand/cross-icon";
import {
  type FailureAction,
  type FailureAdvice,
  failureAdvice,
  isExpected,
} from "../i18n/failure-advice";
import type { UiText } from "../i18n/ui-text";
import { FAILURE_NOTICE_TAG } from "./controls-lift";
import noticeCss from "./failure-notice.css?raw";
import { keepFromPlayer } from "./keep-from-player";
import { playerStage, setOn } from "./player-stage";

export interface FailureNoticeEvents {
  onRetry(): void;
  onSettings(): void;
}

export interface FailureNotice {
  render(state: ViewState): void;
  destroy(): void;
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
    const player = host.isConnected ? playerStage(doc)?.player : undefined;
    const focused = root.activeElement !== null;

    host.remove();

    if (focused) player?.focus();
  };

  const show = ({ message, action }: FailureAdvice, calm: boolean): void => {
    const stage = playerStage(doc);

    if (stage === undefined) return;

    const sentence = doc.createElement("p");
    const close = createButton(doc, "close", crossIcon(doc), hide);
    const actions = action
      .map(({ kind, label }) => [createButton(doc, "action", label, run[kind])])
      .unwrapOr([]);

    sentence.setAttribute("role", calm ? "status" : "alert");
    close.setAttribute("aria-label", text.translate("failure.close"));
    notice.replaceChildren(sentence, ...actions, close);
    setOn(stage, host);
    sentence.textContent = message;
  };

  style.textContent = noticeCss;
  notice.className = "notice";
  root.append(style, notice);
  keepFromPlayer(host);

  return {
    render(state) {
      if (state.kind === "error") show(failureAdvice(state.error, text), isExpected(state.error));
      else hide();
    },
    destroy: hide,
  };
}
