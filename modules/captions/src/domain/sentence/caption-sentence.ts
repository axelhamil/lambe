import { BlockId } from "@lambe/translation/domain/text/value-objects/block-id.vo";
import type { TimeSpan } from "./caption-track";
import type { VideoId } from "./value-objects/video-id.vo";

export interface CaptionSentence {
  id: BlockId;
  index: number;
  startMs: number;
  endMs: number;
  text: string;
  sound: boolean;
  slot: TimeSpan;
}

export type Utterance = Omit<CaptionSentence, "slot">;

export function sentenceId(videoId: VideoId, index: number): BlockId {
  return BlockId.create(`${videoId.value}:${index}`).getValue();
}

export function segmentIdOf({ index }: CaptionSentence): string {
  return `${index}`;
}
