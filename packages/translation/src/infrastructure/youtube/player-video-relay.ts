import { YOUTUBE_SELECTORS } from "./youtube-selectors";

export const VIDEO_QUESTION_EVENT = "lambe:video-question";

export const VIDEO_ANSWER_EVENT = "lambe:video-answer";

const SHARED_KEYS = [
  "videoDetails",
  "videoId",
  "channelId",
  "author",
  "captions",
  "playerCaptionsTracklistRenderer",
  "captionTracks",
  "languageCode",
  "kind",
  "audioTracks",
  "audioTrackId",
];

function playerResponseOf(doc: Document): unknown {
  const player = doc.querySelector(YOUTUBE_SELECTORS.player);

  if (player === null || !("getPlayerResponse" in player)) return undefined;

  return typeof player.getPlayerResponse === "function" ? player.getPlayerResponse() : undefined;
}

function answerOf(doc: Document): string {
  try {
    return JSON.stringify(playerResponseOf(doc), SHARED_KEYS) ?? "";
  } catch {
    return "";
  }
}

export function answerVideoQuestions(doc: Document): void {
  doc.addEventListener(VIDEO_QUESTION_EVENT, () => {
    doc.dispatchEvent(new CustomEvent(VIDEO_ANSWER_EVENT, { detail: answerOf(doc) }));
  });
}
