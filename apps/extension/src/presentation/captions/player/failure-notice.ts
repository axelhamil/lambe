import type { CaptionViewState as ViewState } from "@lambe/captions/application/caption-view-state";
import {
  type FailureAction,
  type FailureAdvice,
  failureAdvice,
  isExpected,
} from "../../shell/i18n/failure-advice";
import type { UiText } from "../../shell/i18n/ui-text";
import { createPanel } from "../../shell/panels/panel";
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

export function mountFailureNotice(
  doc: Document,
  events: FailureNoticeEvents,
  text: UiText,
): FailureNotice {
  const host = doc.createElement(FAILURE_NOTICE_TAG);
  const panel = createPanel(host, noticeCss);
  const run: Record<FailureAction, () => void> = {
    retry: () => events.onRetry(),
    settings: () => events.onSettings(),
  };

  const hide = (): void => {
    const player = host.isConnected ? playerStage(doc)?.player : undefined;
    const focused = doc.activeElement === host;

    panel.hide();
    host.remove();

    if (focused) player?.focus();
  };

  const show = ({ message, action }: FailureAdvice, calm: boolean): void => {
    const stage = playerStage(doc);

    if (stage === undefined) return;

    setOn(stage, host);
    panel.show(
      {
        panel: "notice",
        props: {
          role: calm ? "status" : "alert",
          message,
          actions: action.map(({ kind, label }) => [{ label, run: run[kind] }]).unwrapOr([]),
          closeLabel: text.translate("failure.close"),
          onClose: hide,
        },
      },
      true,
    );
  };

  keepFromPlayer(host);

  return {
    render(state) {
      if (state.kind === "error") show(failureAdvice(state.error, text), isExpected(state.error));
      else hide();
    },
    destroy: hide,
  };
}
