import type { CaptionPlace } from "@lambe/settings/domain/captions/caption-style";
import type { SaveSetting } from "../../settings/ports/save-setting";

export class PlaceCaptionsUseCase {
  public constructor(private readonly save: SaveSetting) {}

  public async execute(place: CaptionPlace | undefined): Promise<void> {
    await this.save({ kind: "caption-place", place });
  }
}
