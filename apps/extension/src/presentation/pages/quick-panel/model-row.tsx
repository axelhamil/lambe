import {
  MODE_MODEL,
  type ModelChoice,
  modeOf,
  TRANSLATION_MODES,
  type TranslationMode,
} from "@lambe/settings/domain/models/translation-mode";
import type { ModeView } from "../../../application/pages/sessions/mode-choice";
import { MODE_LABEL } from "../../shell/i18n/mode-labels";
import type { UiText } from "../../shell/i18n/ui-text";
import { FieldDescription } from "../../shell/ui/components/field";
import { LabeledRow } from "../../shell/ui/labeled-row";
import { SingleChoice } from "../../shell/ui/single-choice";
import { PullCommand } from "./pull-command";

export interface ModelRowProps {
  model: ModelChoice;
  mode: ModeView;
  remakesPage: boolean;
  text: UiText;
  onChoose(mode: TranslationMode): void;
  copy(text: string): Promise<boolean>;
}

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
