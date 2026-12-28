import { useId } from "react";
import { RemoveButton } from "../shell/form/remove-button";
import { hiddenReminder } from "../shell/i18n/hidden-reminder";
import { t } from "../shell/i18n/t";
import { catalogUiText } from "../shell/i18n/ui-text";
import { useOptions } from "../shell/options-page/options-context";
import { Label } from "../shell/ui/components/label";
import { Switch } from "../shell/ui/components/switch";
import { PermissionMissing, type useChangeFeedback } from "./permission-feedback";
import { type SiteRow, siteHost, siteLabel } from "./site-rows";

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
  follow: Follow;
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

export function SiteItem({ row, missing, follow }: SiteItemProps) {
  const { actions, reads } = useOptions();
  const { rule } = row;
  const host = siteHost(rule.origin);
  const id = useId();

  const hideDot = (on: boolean): void => {
    const reminder = on
      ? reads.toggleShortcut().then((shortcut) => hiddenReminder(shortcut, catalogUiText))
      : undefined;

    follow(actions.changeSiteRule.execute({ ...rule, hideBubble: on }), reminder);
  };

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
        onCheckedChange={(on) =>
          follow(actions.changeSiteRule.execute({ ...rule, autoTranslate: on }))
        }
      />
      <RuleSwitch
        id={`${id}-hide`}
        siteId={id}
        label={t("options.sites.hideBubble")}
        checked={rule.hideBubble}
        onCheckedChange={hideDot}
      />
      <RemoveButton
        label={t("options.sites.remove", host)}
        tip={t("options.sites.removeTip")}
        onRemove={() =>
          follow(actions.removeSite.execute(rule.origin), t("options.sites.removed", host))
        }
      />
      {missing && (
        <PermissionMissing
          site={host}
          onRegrant={() => follow(actions.changeSiteRule.execute(rule))}
        />
      )}
    </li>
  );
}
