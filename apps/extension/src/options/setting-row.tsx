import type { ReactNode } from "react";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "../ui/components/field";

export interface SettingRowProps {
  label: string;
  hint?: string;
  htmlFor?: string;
  children?: ReactNode;
}

export function hintIdOf(id: string): string {
  return `${id}-hint`;
}

export function SettingRow({ label, hint, htmlFor, children }: SettingRowProps) {
  return (
    <Field
      orientation="responsive"
      className="@md/field-group:*:data-[slot=input]:basis-72 @md/field-group:*:data-[slot=select-trigger]:basis-72 @md/field-group:*:[[role=combobox]]:basis-72"
    >
      <FieldContent>
        {htmlFor ? (
          <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
        ) : (
          <FieldTitle>{label}</FieldTitle>
        )}
        {hint && <FieldDescription id={htmlFor && hintIdOf(htmlFor)}>{hint}</FieldDescription>}
      </FieldContent>
      {children}
    </Field>
  );
}
