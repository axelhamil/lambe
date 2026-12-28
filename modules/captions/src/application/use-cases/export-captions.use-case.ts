import type { Option } from "@lambe/kernel/option";
import {
  type CaptionFile,
  type CaptionFileFormat,
  captionFile,
} from "../../domain/export/caption-file";
import type { CaptionSurface } from "../ports/caption-surface";
import type { TrackTranslation } from "../sessions/track-translation";

export class ExportCaptionsUseCase {
  public constructor(
    private readonly translation: TrackTranslation,
    private readonly surface: CaptionSurface,
  ) {}

  public execute(format: CaptionFileFormat): Option<CaptionFile> {
    return this.translation.current().map((track) =>
      captionFile({
        format,
        lines: track.shownLines(),
        title: this.surface.readBrief().title,
        videoId: track.source.videoId,
        language: track.shownLanguage(),
      }),
    );
  }
}
