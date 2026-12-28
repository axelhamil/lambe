import { listedModel } from "@lambe/providers/domain/listed-model";
import { pullCommand } from "@lambe/providers/domain/pull-command";
import type { ServerKind } from "@lambe/providers/domain/server";
import {
  MODE_MODEL,
  modeOf,
  TRANSLATION_MODES,
  type TranslationMode,
} from "@lambe/settings/domain/models/translation-mode";
import { RadioChoice } from "../shell/form/radio-choice";
import { MODE_LABEL } from "../shell/i18n/mode-labels";
import { t } from "../shell/i18n/t";
import { catalogUiText } from "../shell/i18n/ui-text";
import { CommandLine } from "../shell/ui/command-line";
import { FieldDescription } from "../shell/ui/components/field";

const MODE_DESCRIPTION = {
  fast: "options.provider.modeDescription.fast",
  quality: "options.provider.modeDescription.quality",
} as const;

const isMode = (value: string): value is TranslationMode =>
  TRANSLATION_MODES.some((mode) => mode === value);

export interface ModeChoiceProps {
  kind: ServerKind;
  model: string;
  models: string[] | undefined;
  onChange(model: string): void;
}

export function ModeChoice({ kind, model, models, onChange }: ModeChoiceProps) {
  const mode = modeOf({ kind, model }).toUndefined();
  const missing =
    mode !== undefined && models !== undefined && listedModel(kind, models, model).isNone();

  const choose = (value: string): void => {
    if (isMode(value)) onChange(MODE_MODEL[value]);
  };

  return (
    <RadioChoice
      id="provider-mode"
      legend={t("options.provider.modeLabel")}
      value={mode}
      choices={TRANSLATION_MODES}
      label={MODE_LABEL}
      description={MODE_DESCRIPTION}
      onChange={choose}
    >
      {mode === undefined && model.trim() !== "" && (
        <FieldDescription>{t("options.provider.modeNone", model.trim())}</FieldDescription>
      )}
      {missing && (
        <div className="flex flex-col gap-2">
          <p role="status">{t("options.provider.modeMissing", MODE_MODEL[mode])}</p>
          <CommandLine command={pullCommand(MODE_MODEL[mode])} text={catalogUiText} />
        </div>
      )}
    </RadioChoice>
  );
}
