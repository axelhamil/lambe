import { DotFace } from "../../shell/brand/dot-face-view";
import type { DotStatus } from "../../shell/brand/dot-state";
import { t } from "../../shell/i18n/t";
import { Field, FieldContent, FieldDescription, FieldTitle } from "../../shell/ui/components/field";

const LEGEND: DotStatus[] = ["rest", "busy", "on", "partial", "error", "unavailable"];

export function DotLegend() {
  return (
    <Field>
      <FieldContent>
        <FieldTitle>{t("options.sites.legendTitle")}</FieldTitle>
        <FieldDescription>{t("options.sites.legendHint")}</FieldDescription>
      </FieldContent>
      <ul className="grid grid-cols-2 gap-2 @md/field-group:grid-cols-3">
        {LEGEND.map((status) => (
          <li key={status} className="flex items-center gap-2">
            <DotFace status={status} />
            {t(`options.sites.legend.${status}`)}
          </li>
        ))}
      </ul>
    </Field>
  );
}
