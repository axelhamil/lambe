import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import { jumpTarget, type SentenceJump } from "../../domain/sentence/sentence-jump";
import type { CaptionSurface } from "../ports/caption-surface";

export class JumpToSentenceUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly surface: CaptionSurface,
  ) {}

  public execute(jump: SentenceJump): void {
    const target = this.captions
      .openTrack()
      .flatMap(({ sentences }) =>
        this.surface.playheadMs().flatMap((playheadMs) => jumpTarget(sentences, playheadMs, jump)),
      );

    if (target.isSome()) this.surface.seekTo(target.unwrap());
  }
}
