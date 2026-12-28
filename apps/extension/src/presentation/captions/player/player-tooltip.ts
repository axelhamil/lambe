import { clamp } from "../../shell/page/placement";
import { playerStage, setOn } from "./player-stage";

export interface PlayerTooltip {
  show(anchor: Element, hint: string, failed: boolean): void;
  hide(): void;
  destroy(): void;
}

const TOOLTIP_CLASS = "lambe-ytp-tooltip";
const TOOLTIP_GAP = 22;
const TOOLTIP_GAP_BELOW = 8;
const TOOLTIP_EDGE = 12;

export function mountPlayerTooltip(doc: Document): PlayerTooltip {
  const tooltip = doc.createElement("div");

  tooltip.className = TOOLTIP_CLASS;
  tooltip.hidden = true;
  tooltip.setAttribute("aria-hidden", "true");

  const place = (player: Element, anchor: Element): void => {
    const frame = player.getBoundingClientRect();
    const box = anchor.getBoundingClientRect();
    const width = tooltip.offsetWidth;
    const center = box.left + box.width / 2 - frame.left;
    const left = clamp(center - width / 2, TOOLTIP_EDGE, frame.width - width - TOOLTIP_EDGE);

    tooltip.style.setProperty("--lambe-ytp-tooltip-left", `${left}px`);
    const above = box.top - frame.top - TOOLTIP_GAP - tooltip.offsetHeight;
    const top = above < 0 ? box.bottom - frame.top + TOOLTIP_GAP_BELOW : above;

    tooltip.style.setProperty("--lambe-ytp-tooltip-top", `${top}px`);
  };

  return {
    show(anchor, hint, failed) {
      const stage = playerStage(doc);

      if (stage === undefined) return;

      setOn(stage, tooltip);

      tooltip.textContent = hint;
      tooltip.style.setProperty("--lambe-ytp-tooltip-left", "0px");

      if (failed) tooltip.setAttribute("data-state", "error");
      else tooltip.removeAttribute("data-state");

      tooltip.hidden = false;
      place(stage.player, anchor);
    },
    hide() {
      tooltip.hidden = true;
    },
    destroy() {
      tooltip.remove();
    },
  };
}
