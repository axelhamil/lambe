import type { CaptionLine } from "../../domain/playback/caption-timeline";

export interface CaptionDisplay {
  update(lines: CaptionLine[]): void;
  clear(): void;
}
