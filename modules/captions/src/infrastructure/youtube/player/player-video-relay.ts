import { playerOf } from "./player-page";

export const VIDEO_QUESTION_EVENT = "lambe:video-question";

export const VIDEO_ANSWER_EVENT = "lambe:video-answer";

export const CAPTIONS_QUESTION_EVENT = "lambe:captions-question";

export const CAPTIONS_ANSWER_EVENT = "lambe:captions-answer";

export type CaptionsQuestion = "read" | "toggle";

export type CaptionsAnswer = "on" | "off" | "unavailable";

const SHARED_KEYS = [
  "videoDetails",
  "videoId",
  "channelId",
  "author",
  "title",
  "shortDescription",
  "isLive",
  "captions",
  "playerCaptionsTracklistRenderer",
  "captionTracks",
  "languageCode",
  "kind",
  "audioTracks",
  "audioTrackId",
];

function playerResponseOf(doc: Document): unknown {
  const player = playerOf(doc);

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

function captionsAnswerOf(doc: Document, question: unknown): CaptionsAnswer {
  const player = playerOf(doc);

  if (player === null || !("isSubtitlesOn" in player) || !("toggleSubtitles" in player))
    return "unavailable";

  const { isSubtitlesOn, toggleSubtitles } = player;

  if (typeof isSubtitlesOn !== "function" || typeof toggleSubtitles !== "function")
    return "unavailable";

  try {
    if (question === "toggle") toggleSubtitles.call(player);

    return isSubtitlesOn.call(player) === true ? "on" : "off";
  } catch {
    return "unavailable";
  }
}

function answerCaptionsQuestion(doc: Document, event: Event): void {
  const question: unknown = event instanceof CustomEvent ? event.detail : undefined;

  doc.dispatchEvent(
    new CustomEvent(CAPTIONS_ANSWER_EVENT, { detail: captionsAnswerOf(doc, question) }),
  );
}

export function answerVideoQuestions(doc: Document): void {
  doc.addEventListener(CAPTIONS_QUESTION_EVENT, (event) => answerCaptionsQuestion(doc, event));
  doc.addEventListener(VIDEO_QUESTION_EVENT, () => {
    doc.dispatchEvent(new CustomEvent(VIDEO_ANSWER_EVENT, { detail: answerOf(doc) }));
  });
}
