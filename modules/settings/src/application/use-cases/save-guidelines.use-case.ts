import { withChange } from "../../domain/settings-change";
import type { SavedSettings, SettingsRepository } from "../ports/settings-repository";

export class SaveGuidelines {
  public constructor(
    private readonly settings: Pick<SettingsRepository, "update">,
    private readonly defaultGuidelines: string,
  ) {}

  public execute(text: string): Promise<SavedSettings> {
    const prompt = this.storedTextOf(text);

    return this.settings.update((current) => withChange(current, { kind: "prompt", prompt }));
  }

  private storedTextOf(text: string): string {
    const trimmed = text.trim();

    return trimmed === this.defaultGuidelines ? "" : trimmed;
  }
}
