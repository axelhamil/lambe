import type { ReactNode } from "react";
import { Field, FieldTitle } from "../ui/components/field";

export interface CaptionRowProps {
  label: string;
  children: ReactNode;
}

export function CaptionRow({ label, children }: CaptionRowProps) {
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
