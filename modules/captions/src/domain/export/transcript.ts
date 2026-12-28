import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { TimedText } from "../sentence/caption-track";
import type { VideoId } from "../sentence/value-objects/video-id.vo";

export type TranscriptStatus = "translated" | "pending" | "missed" | "kept";

export interface TranscriptLine extends TimedText {
  status: TranscriptStatus;
}

export interface Transcript {
  videoId: VideoId;
  source: LanguageCode;
  target: LanguageCode;
  lines: TranscriptLine[];
  finishing: boolean;
}

export interface TranscriptProgress {
  translated: number;
  missed: number;
  pending: number;
  total: number;
}

export function transcriptProgress(lines: TranscriptLine[]): TranscriptProgress {
  const count = (status: TranscriptStatus): number =>
    lines.filter((line) => line.status === status).length;
  const translated = count("translated");
  const missed = count("missed");
  const pending = count("pending");

  return { translated, missed, pending, total: translated + missed + pending };
}

export function spokenLineAt(lines: TranscriptLine[], timeMs: number): number {
  return lines.findLastIndex(({ startMs }) => startMs <= timeMs);
}
