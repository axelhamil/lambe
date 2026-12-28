import type { WatchedVideoSource } from "../../../application/ports/watched-video-source";
import { askPlayer } from "../player/ask-player";
import { playerOf } from "../player/player-page";
import {
  CAPTIONS_ANSWER_EVENT,
  CAPTIONS_QUESTION_EVENT,
  type CaptionsAnswer,
  type CaptionsQuestion,
} from "../player/player-video-relay";
import { YOUTUBE_SELECTORS } from "./youtube-selectors";

export interface CaptionsSwitch {
  state(): CaptionsAnswer;
  press(): void;
}

const PRESSED: Record<string, CaptionsAnswer> = { true: "on", false: "off" };

export function subtitlesButtonSwitch(doc: Document): CaptionsSwitch {
  const button = (): HTMLElement | null => {
    const found = playerOf(doc, "watch")?.querySelector(YOUTUBE_SELECTORS.subtitlesButton);

    return found instanceof HTMLElement ? found : null;
  };

  return {
    state() {
      const shown = button();

      if (shown === null || shown.getAttribute("aria-disabled") === "true") return "unavailable";

      return PRESSED[shown.getAttribute("aria-pressed") ?? ""] ?? "unavailable";
    },
    press: () => button()?.click(),
  };
}

export function playerCaptionsSwitch(doc: Document, videos: WatchedVideoSource): CaptionsSwitch {
  const ask = (detail: CaptionsQuestion): unknown =>
    askPlayer(doc, { question: CAPTIONS_QUESTION_EVENT, answer: CAPTIONS_ANSWER_EVENT, detail });
  const hasCaptions = (): boolean =>
    videos
      .current()
      .map(({ originalLanguages }) => originalLanguages.length > 0)
      .unwrapOr(false);

  return {
    state() {
      const answer = ask("read");

      if ((answer !== "on" && answer !== "off") || !hasCaptions()) return "unavailable";

      return answer;
    },
    press: () => {
      ask("toggle");
    },
  };
}
