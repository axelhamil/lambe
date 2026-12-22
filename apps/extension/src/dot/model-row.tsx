import type { UiText } from "../i18n/ui-text";
import {
  MODE_MODEL,
  type ModelChoice,
  modeOf,
  TRANSLATION_MODES,
  type TranslationMode,
} from "../settings/translation-mode";
import { FieldDescription } from "../ui/components/field";
import { LabeledRow } from "../ui/labeled-row";
import { SingleChoice } from "../ui/single-choice";
import { PullCommand } from "./pull-command";
import type { ModeView } from "./quick-panel-state";

export interface ModelRowProps {
  model: ModelChoice;
  mode: ModeView;
  remakesPage: boolean;
  text: UiText;
  onChoose(mode: TranslationMode): void;
  copy(text: string): Promise<boolean>;
}

const MODE_LABEL = {
  fast: "options.provider.mode.fast",
  quality: "options.provider.mode.quality",
} as const;

export function ModelRow({ model, mode, remakesPage, text, onChoose, copy }: ModelRowProps) {
  if (model.kind !== "ollama")
    return (
      <LabeledRow label={text.translate("panel.model")}>
        <span className="min-w-0 wrap-anywhere">{model.model}</span>
      </LabeledRow>
    );

  const label = text.translate("options.provider.modeLabel");
  const current = modeOf(model);
  const missing = mode.missing.map((asked) => MODE_MODEL[asked]).toUndefined();
  const effect = text.translate(remakesPage ? "panel.modeRemakes" : "panel.modeNext");

  return (
    <div className="grid gap-1.5">
      <LabeledRow label={label}>
        <SingleChoice
          label={label}
          value={mode.asked.toUndefined() ?? current.toUndefined()}
          choices={TRANSLATION_MODES.map((value) => {
            const name = text.translate(MODE_LABEL[value]);

            return { value, name, face: name };
          })}
          onChoose={onChoose}
        />
      </LabeledRow>
      {missing === undefined ? (
        <FieldDescription className="wrap-anywhere">
          {current.isNone() && `${text.translate("panel.otherModel", model.model)} `}
          {effect}
        </FieldDescription>
      ) : (
        <>
          <p role="alert" className="wrap-anywhere">
            {text.translate("panel.modeMissing", missing)}
          </p>
          <PullCommand key={missing} model={missing} text={text} copy={copy} />
        </>
      )}
    </div>
  );
}
