import { t } from "../../i18n/t";
import { listedModel } from "../../settings/listed-model";
import {
  MODE_MODEL,
  modeOf,
  TRANSLATION_MODES,
  type TranslationMode,
} from "../../settings/translation-mode";
import { FieldDescription } from "../../ui/components/field";
import { CommandLine } from "../command-line";
import { RadioChoice } from "../radio-choice";
import type { ProviderKind } from "./provider-model";

const MODE_LABEL = {
  fast: "options.provider.mode.fast",
  quality: "options.provider.mode.quality",
} as const;

const MODE_DESCRIPTION = {
  fast: "options.provider.modeDescription.fast",
  quality: "options.provider.modeDescription.quality",
} as const;

const isMode = (value: string): value is TranslationMode =>
  TRANSLATION_MODES.some((mode) => mode === value);

export interface ModeChoiceProps {
  kind: ProviderKind;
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
        <div role="status" className="flex flex-col gap-2">
          <p>{t("options.provider.modeMissing", MODE_MODEL[mode])}</p>
          <CommandLine text={`ollama pull ${MODE_MODEL[mode]}`} />
        </div>
      )}
    </RadioChoice>
  );
}
