import { Option } from "@lambe/kernel/option";
import type { CaptionSentence } from "./caption-sentence";

export type SentenceJump = "previous" | "replay" | "next";

export function jumpTarget(
  sentences: CaptionSentence[],
  playheadMs: number,
  jump: SentenceJump,
): Option<number> {
  const spoken = sentences.filter(({ sound }) => !sound);
  const starts = [...new Set(spoken.map(({ startMs }) => startMs))];
  const last = starts.findLastIndex((startMs) => startMs <= playheadMs);

  if (jump === "next") return Option.fromNullable(starts[last + 1]);

  if (jump === "replay" || last <= 0) return Option.fromNullable(starts[last]);

  return Option.fromNullable(starts[last - 1]);
}
