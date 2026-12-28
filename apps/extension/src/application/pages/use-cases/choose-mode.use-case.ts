import { Option } from "@lambe/kernel/option";
import { listedModel } from "@lambe/providers/domain/listed-model";
import { MODE_MODEL, type TranslationMode } from "@lambe/settings/domain/models/translation-mode";
import type { ModeView } from "../../../presentation/pages/quick-panel/quick-panel-state";

export interface ModeSwitchDeps {
  installedModels(): Promise<string[] | undefined>;
  currentModel(): string;
  save(model: string): Promise<boolean>;
  changed(): void;
}

export interface ModeSwitch {
  view(): ModeView;
  choose(mode: TranslationMode): Promise<void>;
  settle(model: string): boolean;
  forgetMissing(): void;
}

const REST: ModeView = { asked: Option.none(), missing: Option.none() };

export function createModeSwitch(deps: ModeSwitchDeps): ModeSwitch {
  let view = REST;

  const show = (next: ModeView): void => {
    view = next;
    deps.changed();
  };

  return {
    view: () => view,
    async choose(mode) {
      const asking: ModeView = { asked: Option.some(mode), missing: Option.none() };
      const model = MODE_MODEL[mode];

      show(asking);

      const models = await deps.installedModels();

      if (view !== asking) return;

      if (models !== undefined && listedModel("ollama", models, model).isNone()) {
        show({ asked: Option.none(), missing: Option.some(mode) });

        return;
      }

      const saved = await deps.save(model);
      const nothingToAwait = !saved || deps.currentModel() === model;

      if (nothingToAwait && view === asking) show(REST);
    },
    settle(model) {
      const asked = view.asked.filter((mode) => MODE_MODEL[mode] === model).isSome();

      if (asked) view = REST;

      return asked;
    },
    forgetMissing() {
      if (view.missing.isSome()) view = REST;
    },
  };
}
