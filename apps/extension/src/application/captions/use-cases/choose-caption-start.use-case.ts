import type { SettingsReader } from "@lambe/settings/application/ports/settings-repository";
import type { PageChange } from "@lambe/settings/domain/settings-change";
import type { SaveSetting } from "../../settings/ports/save-setting";
import type { PlayerCaptions } from "../ports/player-captions";
import type { CaptionStartChoice } from "../sessions/caption-start-choice";

export interface CaptionStartRequest {
  scope: "always" | "channel";
  on: boolean;
}

export interface ChooseCaptionStartDeps {
  captions: PlayerCaptions;
  choice: CaptionStartChoice;
  settings: Pick<SettingsReader, "load">;
  save: SaveSetting;
}

export class ChooseCaptionStartUseCase {
  public constructor(private readonly deps: ChooseCaptionStartDeps) {}

  public async execute({ scope, on }: CaptionStartRequest): Promise<void> {
    const change = scope === "always" ? this.always(on) : this.onChannel(on);

    if (change === undefined) return;

    const { captions, choice, settings, save } = this.deps;
    const isSaved = await save(change);
    const loaded = await settings.load();

    choice.follow(loaded.settings);

    if (isSaved && on) captions.startNow();
  }

  private always(on: boolean): PageChange {
    return { kind: "start-always", on };
  }

  private onChannel(on: boolean): PageChange | undefined {
    return this.deps.captions
      .channel()
      .map(
        ({ id, name }): PageChange => ({
          kind: "start-channel",
          channel: { id: id.value, name },
          on,
        }),
      )
      .toUndefined();
  }
}
