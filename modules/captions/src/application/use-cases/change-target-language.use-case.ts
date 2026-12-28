import type { EventPublisher } from "@lambe/kernel/event-bus";
import { Result } from "@lambe/kernel/result";
import { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import type { TranslatedTracks } from "../../domain/track/translated-tracks";
import type { TrackTranslation } from "../sessions/track-translation";

export interface TargetLanguageError {
  code: "TARGET_LANGUAGE_INVALID";
  message: string;
}

export class ChangeTargetLanguageUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly tracks: TranslatedTracks,
    private readonly translation: TrackTranslation,
    private readonly events: EventPublisher,
  ) {}

  public execute(input: { target: string }): Result<void, TargetLanguageError> {
    const target = LanguageCode.create(input.target);

    if (target.isFailure)
      return Result.fail({ code: "TARGET_LANGUAGE_INVALID", message: target.getError() });

    this.translateInto(target.getValue());
    this.events.publish(this.captions.pullDomainEvents());

    return Result.ok();
  }

  private translateInto(target: LanguageCode): void {
    if (this.tracks.isInto(target)) return;

    const track = this.captions.openTrack();

    this.tracks.retarget(target);

    if (track.isSome()) this.translation.start(track.unwrap().source);
  }
}
