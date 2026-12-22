import type { ReactNode } from "react";
import { type MessageKey, t } from "../i18n/t";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "../ui/components/field";
import { RadioGroup, RadioGroupItem } from "../ui/components/radio-group";
import { hintIdOf } from "./setting-row";

export interface RadioChoiceProps<T extends string> {
  id: string;
  legend: string;
  value: T | undefined;
  choices: readonly T[];
  label: Record<T, MessageKey>;
  description: Record<T, MessageKey>;
  onChange(value: string): void;
  children?: ReactNode;
}

export function RadioChoice<T extends string>({
  id,
  legend,
  value,
  choices,
  label,
  description,
  onChange,
  children,
}: RadioChoiceProps<T>) {
  return (
    <FieldSet>
      <FieldLegend variant="label">{legend}</FieldLegend>
      <RadioGroup value={value ?? ""} onValueChange={onChange} className="gap-gutter">
        {choices.map((choice) => {
          const choiceId = `${id}-${choice}`;

          return (
            <Field key={choice} orientation="horizontal">
              <RadioGroupItem value={choice} id={choiceId} aria-describedby={hintIdOf(choiceId)} />
              <FieldContent>
                <FieldLabel htmlFor={choiceId}>{t(label[choice])}</FieldLabel>
                <FieldDescription id={hintIdOf(choiceId)}>
                  {t(description[choice])}
                </FieldDescription>
              </FieldContent>
            </Field>
          );
        })}
      </RadioGroup>
      {children}
    </FieldSet>
  );
}
