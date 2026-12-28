import type { DotPlace } from "@lambe/settings/domain/pages/dot-place";
import type { SaveSetting } from "../../settings/ports/save-setting";

export class PlaceDotUseCase {
  public constructor(private readonly save: SaveSetting) {}

  public async execute(dotPlace: DotPlace): Promise<void> {
    await this.save({ kind: "dot-place", dotPlace });
  }
}
