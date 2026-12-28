import { YOUTUBE_SELECTORS } from "../surface/youtube-selectors";

export type PlayerPage = "watch" | "shorts" | "embed";

const PLAYER_OF: Record<PlayerPage, string> = {
  watch: YOUTUBE_SELECTORS.player,
  shorts: YOUTUBE_SELECTORS.shortsPlayer,
  embed: YOUTUBE_SELECTORS.player,
};

export function playerPageAt(pathname: string): PlayerPage {
  if (pathname.startsWith("/shorts/")) return "shorts";

  return pathname.startsWith("/embed/") ? "embed" : "watch";
}

export function playerPageOf(doc: Document): PlayerPage {
  return playerPageAt(doc.location?.pathname ?? "");
}

export function playerOf(doc: Document, page: PlayerPage = playerPageOf(doc)): Element | null {
  return doc.querySelector(PLAYER_OF[page]);
}
