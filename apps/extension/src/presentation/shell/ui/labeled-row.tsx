import type { ReactNode } from "react";
import { Field, FieldTitle } from "./components/field";

export interface LabeledRowProps {
  label: string;
  children: ReactNode;
}

export function LabeledRow({ label, children }: LabeledRowProps) {
  return (
    <Field
      aria-label={label}
      orientation="horizontal"
      className="flex-wrap justify-between gap-x-4 gap-y-1.5"
    >
      <FieldTitle>{label}</FieldTitle>
      {children}
    </Field>
  );
}
