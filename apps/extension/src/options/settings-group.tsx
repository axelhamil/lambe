import { type ReactNode, useId } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/components/card";
import { FieldGroup } from "../ui/components/field";

export interface SettingsGroupProps {
  title: string;
  hint?: string;
  children: ReactNode;
}

export function SettingsGroup({ title, hint, children }: SettingsGroupProps) {
  const id = useId();

  return (
    <Card role="region" aria-labelledby={id}>
      <CardHeader>
        <CardTitle className="text-base leading-normal">
          <h2 id={id}>{title}</h2>
        </CardTitle>
        {hint && <CardDescription>{hint}</CardDescription>}
      </CardHeader>
      <CardContent>
        <FieldGroup className="gap-6">{children}</FieldGroup>
      </CardContent>
    </Card>
  );
}
