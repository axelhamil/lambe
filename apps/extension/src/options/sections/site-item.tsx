import { useId } from "react";
import { currentShortcut } from "../../activation/shortcut";
import { hiddenReminder } from "../../i18n/hidden-reminder";
import { t } from "../../i18n/t";
import { catalogUiText } from "../../i18n/ui-text";
import { Label } from "../../ui/components/label";
import { Switch } from "../../ui/components/switch";
import { RemoveButton } from "../remove-button";
import { PermissionMissing, type useChangeFeedback } from "./permission-feedback";
import { type SiteRow, siteHost, siteLabel, type sitesModel } from "./sites-model";

export type SitesModel = ReturnType<typeof sitesModel>;

export type Follow = ReturnType<typeof useChangeFeedback>["follow"];

export interface RuleSwitchProps {
  id: string;
  siteId: string;
  label: string;
  checked: boolean;
  onCheckedChange(on: boolean): void;
}

export interface SiteItemProps {
  row: SiteRow;
  missing: boolean;
  model: SitesModel;
  follow: Follow;
}

export async function hiddenToast(): Promise<string> {
  return hiddenReminder(await currentShortcut(chrome.commands), catalogUiText);
}

function RuleSwitch({ id, siteId, label, checked, onCheckedChange }: RuleSwitchProps) {
  return (
    <span className="flex items-center gap-2">
      <Switch
        id={id}
        aria-labelledby={`${id}-label ${siteId}`}
        checked={checked}
        onCheckedChange={onCheckedChange}
      />
      <Label id={`${id}-label`} htmlFor={id}>
        {label}
      </Label>
    </span>
  );
}

export function SiteItem({ row, missing, model, follow }: SiteItemProps) {
  const { rule } = row;
  const host = siteHost(rule.origin);
  const id = useId();

  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-3 *:data-remove:col-start-3 *:data-remove:row-start-1 *:data-[slot=item]:col-span-full @md/field-group:col-span-full @md/field-group:grid-cols-subgrid @md/field-group:*:data-remove:col-start-4">
      <span id={id} className="col-span-2 wrap-anywhere @md/field-group:col-span-1">
        {siteLabel(rule.origin)}
      </span>
      <RuleSwitch
        id={`${id}-auto`}
        siteId={id}
        label={t("options.sites.autoTranslate")}
        checked={rule.autoTranslate}
        onCheckedChange={(on) => follow(model.setRule({ ...rule, autoTranslate: on }))}
      />
      <RuleSwitch
        id={`${id}-hide`}
        siteId={id}
        label={t("options.sites.hideBubble")}
        checked={rule.hideBubble}
        onCheckedChange={(on) =>
          follow(model.setRule({ ...rule, hideBubble: on }), on ? hiddenToast() : undefined)
        }
      />
      <RemoveButton
        label={t("options.sites.remove", host)}
        tip={t("options.sites.removeTip")}
        onRemove={() => follow(model.removeRule(rule.origin), t("options.sites.removed", host))}
      />
      {missing && <PermissionMissing site={host} onRegrant={() => follow(model.setRule(rule))} />}
    </li>
  );
}
