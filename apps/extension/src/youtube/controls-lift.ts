import type { PlayerPage } from "@lambe/captions/infrastructure/youtube/player/player-page";
import { YOUTUBE_SELECTORS } from "@lambe/captions/infrastructure/youtube/surface/youtube-selectors";
import { controlsRoot, type PlayerStage } from "./player-stage";

export const CAPTION_PANEL_TAG = "lambe-caption-panel";

export const FAILURE_NOTICE_TAG = "lambe-failure-notice";

export const TRANSCRIPT_TAG = "lambe-transcript";

const SHORT_EMBED_PX = 300;

const CONTROL_BARS: Record<PlayerPage, string> = {
  watch: [YOUTUBE_SELECTORS.chromeBottom, YOUTUBE_SELECTORS.fullscreenQuickActions].join(", "),
  shorts: YOUTUBE_SELECTORS.shortsDetails,
  embed: YOUTUBE_SELECTORS.embedBars,
};

function barsOf(stage: PlayerStage): Element[] {
  if (stage.page === "embed" && !controlsShown(stage)) return [];

  return [...(controlsRoot(stage)?.querySelectorAll(CONTROL_BARS[stage.page]) ?? [])];
}

function liftOver(player: Element, bars: Element[]): number {
  const bottom = player.getBoundingClientRect().bottom;
  const tops = bars
    .map((bar) => bar.getBoundingClientRect())
    .filter((rect) => rect.height > 0)
    .map((rect) => rect.top);

  return tops.length === 0 ? 0 : Math.max(0, Math.round(bottom - Math.min(...tops)));
}

export function changingControls(stage: PlayerStage): Element | null {
  if (stage.page === "watch") return null;

  const selector =
    stage.page === "shorts" ? YOUTUBE_SELECTORS.shortsDetails : YOUTUBE_SELECTORS.embedControls;

  return controlsRoot(stage)?.querySelector(selector) ?? null;
}

export function controlsShown(stage: PlayerStage): boolean {
  const { page, player } = stage;

  if (page === "shorts") return true;

  if (page === "watch") return !player.classList.contains(YOUTUBE_SELECTORS.autohideClass);

  if (player.getBoundingClientRect().height < SHORT_EMBED_PX) return false;

  return (
    changingControls(stage)?.classList.contains(YOUTUBE_SELECTORS.embedControlsShownClass) === true
  );
}

export function noticeDrop({ player, element }: PlayerStage): number {
  const notice = element.querySelector(FAILURE_NOTICE_TAG)?.getBoundingClientRect();

  if (notice === undefined || notice.height === 0) return 0;

  return Math.max(0, Math.round(notice.bottom - player.getBoundingClientRect().top));
}

export function controlsLift(stage: PlayerStage): number {
  return liftOver(stage.player, barsOf(stage));
}

export function captionsLift(stage: PlayerStage): number {
  const panels =
    stage.page === "watch" ? [...stage.player.querySelectorAll(CAPTION_PANEL_TAG)] : [];

  return liftOver(stage.player, [...barsOf(stage), ...panels]);
}
