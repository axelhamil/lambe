import type { CaptionStyle } from "@lambe/settings/domain/captions/caption-style";
import type { SaveSetting } from "../../settings/ports/save-setting";

export class StyleCaptionsUseCase {
  public constructor(private readonly save: SaveSetting) {}

  public async execute(style: Partial<CaptionStyle>): Promise<void> {
    await this.save({ kind: "caption-style", style });
  }
}
