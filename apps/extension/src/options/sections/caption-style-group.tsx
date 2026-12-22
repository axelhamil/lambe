import { CAPTION_BACKGROUND_LABEL, CAPTION_SIZE_LABEL } from "../../i18n/caption-style-labels";
import { type MessageKey, t } from "../../i18n/t";
import {
  CAPTION_BACKGROUNDS,
  CAPTION_SIZES,
  captionStyleSchema,
} from "../../settings/caption-style";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { toastSaved } from "../saved-toast";
import { hintIdOf, SettingRow } from "../setting-row";
import { SettingsGroup } from "../settings-group";
import { useSettings } from "../use-settings";
import { CaptionPreview } from "./caption-preview";

export interface StepSelectProps<T extends string> {
  id: string;
  label: string;
  hint: string;
  value: T;
  steps: readonly T[];
  stepLabel: Record<T, MessageKey>;
  onChange(value: string): void;
}

function StepSelect<T extends string>({
  id,
  label,
  hint,
  value,
  steps,
  stepLabel,
  onChange,
}: StepSelectProps<T>) {
  return (
    <SettingRow htmlFor={id} label={label} hint={hint}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} aria-describedby={hintIdOf(id)}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {steps.map((step) => (
            <SelectItem key={step} value={step}>
              {t(stepLabel[step])}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </SettingRow>
  );
}

export function CaptionStyleGroup() {
  const { loaded, update } = useSettings();
  const { captionStyle } = loaded.settings;

  const change = (next: Record<string, string>): void => {
    void update((current) => ({
      ...current,
      captionStyle: captionStyleSchema
        .catch(current.captionStyle)
        .parse({ ...current.captionStyle, ...next }),
    })).then((saved) => toastSaved(saved, t("options.youtube.styleSaved")));
  };

  return (
    <SettingsGroup title={t("options.youtube.styleTitle")} hint={t("options.youtube.styleHint")}>
      <CaptionPreview style={captionStyle} />
      <StepSelect
        id="caption-size"
        label={t("youtube.size.label")}
        hint={t("options.youtube.sizeHint")}
        value={captionStyle.size}
        steps={CAPTION_SIZES}
        stepLabel={CAPTION_SIZE_LABEL}
        onChange={(value) => change({ size: value })}
      />
      <StepSelect
        id="caption-background"
        label={t("youtube.background.label")}
        hint={t("options.youtube.backgroundHint")}
        value={captionStyle.background}
        steps={CAPTION_BACKGROUNDS}
        stepLabel={CAPTION_BACKGROUND_LABEL}
        onChange={(value) => change({ background: value })}
      />
    </SettingsGroup>
  );
}
