import { type MessageKey, t } from "../i18n/t";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/components/select";
import { hintIdOf, SettingRow } from "./setting-row";

export interface StepSelectProps<T extends string> {
  id: string;
  label: string;
  hint: string;
  value: T;
  steps: readonly T[];
  stepLabel: Record<T, MessageKey>;
  onChange(step: T): void;
}

export function StepSelect<T extends string>({
  id,
  label,
  hint,
  value,
  steps,
  stepLabel,
  onChange,
}: StepSelectProps<T>) {
  const choose = (value: string): void => {
    const chosen = steps.find((step) => step === value);

    if (chosen !== undefined) onChange(chosen);
  };

  return (
    <SettingRow htmlFor={id} label={label} hint={hint}>
      <Select value={value} onValueChange={choose}>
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
