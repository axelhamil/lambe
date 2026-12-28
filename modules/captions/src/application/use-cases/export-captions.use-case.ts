import type { Option } from "@lambe/kernel/option";
import type { VideoCaptions } from "../../domain/captions/video-captions.aggregate";
import {
  type CaptionFile,
  type CaptionFileFormat,
  captionFile,
} from "../../domain/export/caption-file";
import type { CaptionSurface } from "../ports/caption-surface";

export class ExportCaptionsUseCase {
  public constructor(
    private readonly captions: VideoCaptions,
    private readonly surface: CaptionSurface,
  ) {}

  public execute(format: CaptionFileFormat): Option<CaptionFile> {
    return this.captions.openTrack().map((track) =>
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
