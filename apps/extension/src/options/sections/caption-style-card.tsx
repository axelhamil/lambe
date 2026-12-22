import { CAPTION_BACKGROUND_LABEL, CAPTION_SIZE_LABEL } from "../../i18n/caption-style-labels";
import { type MessageKey, t } from "../../i18n/t";
import {
  CAPTION_BACKGROUNDS,
  CAPTION_SIZES,
  captionStyleSchema,
} from "../../settings/caption-style";
import { Card, CardContent } from "../components/ui/card";
import { Field, FieldDescription, FieldGroup } from "../components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { TipLabel } from "../help-tip";
import { toastSaved } from "../saved-toast";
import { useSettings } from "../use-settings";

export interface StepSelectProps<T extends string> {
  id: string;
  label: string;
  tip: string;
  value: T;
  steps: readonly T[];
  stepLabel: Record<T, MessageKey>;
  onChange(value: string): void;
}

function StepSelect<T extends string>({
  id,
  label,
  tip,
  value,
  steps,
  stepLabel,
  onChange,
}: StepSelectProps<T>) {
  return (
    <Field>
      <TipLabel htmlFor={id} label={label} tip={tip} />
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="md:max-w-xs">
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
    </Field>
  );
}

export function CaptionStyleCard() {
  const { loaded, update } = useSettings();
  const { size, background } = loaded.settings.captionStyle;

  const change = (next: Record<string, string>): void => {
    void update((current) => ({
      ...current,
      captionStyle: captionStyleSchema
        .catch(current.captionStyle)
        .parse({ ...current.captionStyle, ...next }),
    })).then((saved) => toastSaved(saved, t("options.youtube.styleSaved")));
  };

  return (
    <Card>
      <CardContent>
        <FieldGroup>
          <StepSelect
            id="caption-size"
            label={t("youtube.size.label")}
            tip={t("options.youtube.sizeTip")}
            value={size}
            steps={CAPTION_SIZES}
            stepLabel={CAPTION_SIZE_LABEL}
            onChange={(value) => change({ size: value })}
          />
          <StepSelect
            id="caption-background"
            label={t("youtube.background.label")}
            tip={t("options.youtube.backgroundTip")}
            value={background}
            steps={CAPTION_BACKGROUNDS}
            stepLabel={CAPTION_BACKGROUND_LABEL}
            onChange={(value) => change({ background: value })}
          />
          <FieldDescription>{t("options.youtube.styleHint")}</FieldDescription>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
