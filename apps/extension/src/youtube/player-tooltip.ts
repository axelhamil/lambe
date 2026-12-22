import { YOUTUBE_SELECTORS } from "@lambe/translation/infrastructure/youtube/youtube-selectors";

export interface PlayerTooltip {
  show(anchor: Element, hint: string, failed: boolean): void;
  hide(): void;
  destroy(): void;
}

const TOOLTIP_CLASS = "lambe-ytp-tooltip";
const TOOLTIP_GAP = 22;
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
    const left = Math.max(
      TOOLTIP_EDGE,
      Math.min(frame.width - width - TOOLTIP_EDGE, center - width / 2),
    );

    tooltip.style.setProperty("--lambe-ytp-tooltip-left", `${left}px`);
    tooltip.style.setProperty(
      "--lambe-ytp-tooltip-top",
      `${box.top - frame.top - TOOLTIP_GAP - tooltip.offsetHeight}px`,
    );
  };

  return {
    show(anchor, hint, failed) {
      const player = anchor.closest(YOUTUBE_SELECTORS.player);

      if (player === null) return;

      if (tooltip.parentElement !== player) player.append(tooltip);

      tooltip.textContent = hint;
      tooltip.style.setProperty("--lambe-ytp-tooltip-left", "0px");

      if (failed) tooltip.setAttribute("data-state", "error");
      else tooltip.removeAttribute("data-state");

      tooltip.hidden = false;
      place(player, anchor);
    },
    hide() {
      tooltip.hidden = true;
    },
    destroy() {
      tooltip.remove();
    },
  };
}
