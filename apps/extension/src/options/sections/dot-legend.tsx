import type { DotStatus } from "../../dot/dot-state";
import { t } from "../../i18n/t";
import { Field, FieldContent, FieldDescription, FieldTitle } from "../../ui/components/field";
import { DotFace } from "../dot-face";

const LEGEND: DotStatus[] = ["rest", "busy", "on", "partial", "error", "unavailable"];

export function DotLegend() {
  return (
    <Field>
      <FieldContent>
        <FieldTitle>{t("options.sites.legendTitle")}</FieldTitle>
        <FieldDescription>{t("options.sites.legendHint")}</FieldDescription>
      </FieldContent>
      <ul className="grid grid-cols-2 gap-inline @md/field-group:grid-cols-3">
        {LEGEND.map((status) => (
          <li key={status} className="flex items-center gap-inline">
            <DotFace status={status} />
            {t(`options.sites.legend.${status}`)}
          </li>
        ))}
      </ul>
    </Field>
  );
}
