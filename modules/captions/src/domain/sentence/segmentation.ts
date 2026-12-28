import { slotsOf } from "../layout/caption-slots";
import type { CaptionSentence } from "./caption-sentence";
import type { CaptionTrack } from "./caption-track";
import { cuedSentences } from "./cued-sentences";
import { spokenSentences } from "./spoken-sentences";

export function segmentSentences(track: CaptionTrack): CaptionSentence[] {
  const utterances = track.generated ? spokenSentences(track) : cuedSentences(track);
  const slots = slotsOf(utterances);

  return utterances.map((utterance, index) => ({
    ...utterance,
    slot: slots[index] ?? { startMs: utterance.startMs, endMs: utterance.endMs },
  }));
}
