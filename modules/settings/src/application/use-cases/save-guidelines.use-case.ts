import { storedGuidelinesOf } from "../../domain/guidelines";
import { withChange } from "../../domain/settings-change";
import type { SavedSettings, SettingsRepository } from "../ports/settings-repository";

export class SaveGuidelinesUseCase {
  public constructor(
    private readonly settings: Pick<SettingsRepository, "update">,
    private readonly defaultText: string,
  ) {}

  public execute(text: string): Promise<SavedSettings> {
    const prompt = storedGuidelinesOf(text, this.defaultText);

    return this.settings.update((current) => withChange(current, { kind: "prompt", prompt }));
  }
}
