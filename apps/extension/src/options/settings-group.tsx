import { type ReactNode, useId } from "react";
import { FieldGroup } from "../ui/components/field";

export interface SettingsGroupProps {
  title: string;
  hint?: string;
  children: ReactNode;
}

export function SettingsGroup({ title, hint, children }: SettingsGroupProps) {
  const id = useId();

  return (
    <section
      data-slot="settings-group"
      aria-labelledby={id}
      className="grid gap-x-page gap-y-gutter lg:grid-cols-settings"
    >
      <hgroup className="flex flex-col gap-tight">
        <h2 id={id}>{title}</h2>
        {hint && <p>{hint}</p>}
      </hgroup>
      <FieldGroup>{children}</FieldGroup>
    </section>
  );
}
