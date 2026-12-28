import { jumpTarget, type SentenceJump } from "../../domain/sentence/sentence-jump";
import type { CaptionSurface } from "../ports/caption-surface";
import type { TrackTranslation } from "../sessions/track-translation";

export class JumpToSentenceUseCase {
  public constructor(
    private readonly translation: TrackTranslation,
    private readonly surface: CaptionSurface,
  ) {}

  public execute(jump: SentenceJump): void {
    const target = this.translation
      .current()
      .flatMap(({ sentences }) =>
        this.surface.playheadMs().flatMap((playheadMs) => jumpTarget(sentences, playheadMs, jump)),
      );

    if (target.isSome()) this.surface.seekTo(target.unwrap());
  }
}
