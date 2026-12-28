import type { CaptionSurface } from "../ports/caption-surface";

export class SeekToLineUseCase {
  public constructor(private readonly surface: CaptionSurface) {}

  public execute(startMs: number): void {
    this.surface.seekTo(startMs);
  }
}
