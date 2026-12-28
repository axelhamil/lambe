import { listedModel } from "@lambe/providers/domain/listed-model";
import { MODE_MODEL, type TranslationMode } from "@lambe/settings/domain/models/translation-mode";
import type { SaveSetting } from "../../settings/ports/save-setting";
import type { ModeChoice } from "../sessions/mode-choice";

export interface ChooseModeDeps {
  choice: ModeChoice;
  save: SaveSetting;
  installedModels(): Promise<string[] | undefined>;
  currentModel(): string;
}

export class ChooseModeUseCase {
  public constructor(private readonly deps: ChooseModeDeps) {}

  public async execute(mode: TranslationMode): Promise<void> {
    const { choice, save, installedModels, currentModel } = this.deps;
    const model = MODE_MODEL[mode];
    const asking = choice.ask(mode);
    const models = await installedModels();

    if (choice.view() !== asking) return;

    if (models !== undefined && listedModel("ollama", models, model).isNone())
      return choice.miss(mode);

    const saved = await save({ kind: "model", model });
    const nothingToAwait = !saved || currentModel() === model;

    if (nothingToAwait && choice.view() === asking) choice.rest();
  }
}
