import type { ReactNode } from "react";
import { Field, FieldContent, FieldDescription, FieldLabel } from "../ui/components/field";
import { Switch } from "../ui/components/switch";
import { hintIdOf } from "./setting-row";

export interface SwitchFieldProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange(on: boolean): void;
  children?: ReactNode;
}

export function SwitchField({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  children,
}: SwitchFieldProps) {
  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <FieldDescription id={hintIdOf(id)}>{description}</FieldDescription>
        {children}
      </FieldContent>
      <Switch
        id={id}
        aria-describedby={hintIdOf(id)}
        checked={checked}
        onCheckedChange={onCheckedChange}
      />
    </Field>
  );
}
