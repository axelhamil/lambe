import {
  type PlayerPage,
  playerOf,
  playerPageOf,
} from "@lambe/captions/infrastructure/youtube/player/player-page";
import { YOUTUBE_SELECTORS } from "@lambe/captions/infrastructure/youtube/surface/youtube-selectors";

export interface PlayerStage {
  page: PlayerPage;
  player: HTMLElement;
  element: HTMLElement;
}

const CONTROLS = "button, a, input, [role='slider']";

export function playerStage(doc: Document): PlayerStage | undefined {
  const page = playerPageOf(doc);
  const player = playerOf(doc, page);

  if (!(player instanceof HTMLElement)) return undefined;

  const element = page === "embed" ? (player.parentElement ?? player) : player;

  return { page, player, element };
}

export function setOn({ page, element }: PlayerStage, host: HTMLElement): void {
  host.setAttribute("data-page", page);

  if (host.parentNode !== element) element.append(host);
}

export function controlsRoot({ page, player }: PlayerStage): Element | null {
  if (page === "shorts") return player.closest(YOUTUBE_SELECTORS.shortsReel);

  return page === "embed" ? player.ownerDocument.body : player;
}

export function controlsScope(stage: PlayerStage): Element | null {
  if (stage.page === "shorts") return stage.player.closest(YOUTUBE_SELECTORS.shortsFeed);

  return controlsRoot(stage);
}

export function buttonSeat(stage: PlayerStage): Element | undefined {
  const root = controlsRoot(stage);

  if (stage.page === "shorts")
    return root?.querySelector(YOUTUBE_SELECTORS.shortsMenu) ?? undefined;

  if (stage.page === "watch")
    return root?.querySelector(YOUTUBE_SELECTORS.subtitlesButton) ?? undefined;

  const corner = root?.querySelector(YOUTUBE_SELECTORS.embedCorner);

  return (
    corner?.querySelector(YOUTUBE_SELECTORS.embedSubtitles) ??
    [...(corner?.children ?? [])].findLast((child) => !child.matches(".ytp-button"))
  );
}

export function isOnTheVideo(stage: PlayerStage, target: Element): boolean {
  if (stage.page === "embed") return target.closest(CONTROLS) === null;

  return stage.player.contains(target) && target.closest(YOUTUBE_SELECTORS.chromeBottom) === null;
}
