import { YOUTUBE_SELECTORS } from "@lambe/translation/infrastructure/youtube/youtube-selectors";

export const CAPTION_PANEL_TAG = "lambe-caption-panel";

export const FAILURE_NOTICE_TAG = "lambe-failure-notice";

export const TRANSCRIPT_TAG = "lambe-transcript";

const CONTROL_BARS = [
  YOUTUBE_SELECTORS.chromeBottom,
  YOUTUBE_SELECTORS.fullscreenQuickActions,
].join(", ");

function liftOver(player: Element, selector: string): number {
  const bottom = player.getBoundingClientRect().bottom;
  const tops = [...player.querySelectorAll(selector)]
    .map((bar) => bar.getBoundingClientRect())
    .filter((rect) => rect.height > 0)
    .map((rect) => rect.top);

  return tops.length === 0 ? 0 : Math.max(0, Math.round(bottom - Math.min(...tops)));
}

export function noticeDrop(player: Element): number {
  const notice = player.querySelector(FAILURE_NOTICE_TAG)?.getBoundingClientRect();

  if (notice === undefined || notice.height === 0) return 0;

  return Math.max(0, Math.round(notice.bottom - player.getBoundingClientRect().top));
}

export function controlsLift(player: Element): number {
  return liftOver(player, CONTROL_BARS);
}

export function captionsLift(player: Element): number {
  return liftOver(player, `${CONTROL_BARS}, ${CAPTION_PANEL_TAG}`);
}
